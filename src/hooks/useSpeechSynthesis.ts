'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  INTERVIEW_LANGUAGE_META,
  normalizeInterviewLanguage,
} from '@/lib/i18n';
import type { Messages } from '@/lib/i18n/types';
import type { InterviewLanguage, TtsEngine } from '@/lib/types';
import {
  cleanTextForSpeech,
  coalesceSpeakableChunks,
  isRawPcmMimeType,
  splitIntoBalancedSpeechChunks,
  splitIntoSpeakableSentences,
  trimPcmSilence,
  wrapPcmAsWav,
} from '@/lib/voice/audio-utils';
import { GaplessPcmStreamPlayer } from '@/lib/voice/pcm-stream-player';

export interface UseSpeechSynthesisOptions {
  engine: TtsEngine;
  language: InterviewLanguage;
  speechRate: number;
  browserVoiceName?: string;
  errorMessages: Messages['interview']['voiceErrors'];
  geminiSettings?: {
    baseUrl?: string;
    apiKey?: string;
    model?: string;
    voice?: string;
    fallbackProviderApiKey?: string;
  };
  cloudSettings?: {
    baseUrl?: string;
    apiKey?: string;
    model?: string;
    voice?: string;
    fallbackProviderApiKey?: string;
  };
  onQueueComplete?: () => void;
}

export interface SpeakOptions {
  rateOverride?: number;
  languageOverride?: InterviewLanguage;
}

interface QueuedSentence {
  text: string;
  messageId?: string;
  rateOverride?: number;
  languageOverride?: InterviewLanguage;
}

interface ActiveBrowserUtteranceState {
  fullText: string;
  charOffset: number;
  lastRelativeCharIndex: number;
  messageId?: string;
  bcp47: string;
  preferredVoiceName?: string;
  rateOverride?: number;
}

const FIRST_AUDIO_WATCHDOG_MS = 8000;

function clampSpeechRate(rate: number): number {
  return Math.max(0.5, Math.min(2, Number.isFinite(rate) ? rate : 1.0));
}

export function scoreVoiceNaturalness(
  voice: Pick<SpeechSynthesisVoice, 'name' | 'lang' | 'localService'>,
  bcp47: string
): number {
  const voiceLang = voice.lang.toLowerCase();
  const targetLang = bcp47.toLowerCase();
  const baseLang = targetLang.split('-')[0];

  if (!voiceLang.startsWith(baseLang)) {
    return -1000;
  }

  let score = voiceLang === targetLang ? 120 : 60;
  const lowerName = voice.name.toLowerCase();

  if (lowerName.includes('online (natural)') || lowerName.includes('natural')) {
    score += 90;
  }
  if (lowerName.includes('neural')) {
    score += 75;
  }
  if (lowerName.includes('google')) {
    score += 55;
  }
  if (
    lowerName.includes('aria') ||
    lowerName.includes('jenny') ||
    lowerName.includes('guy') ||
    lowerName.includes('sonia') ||
    lowerName.includes('ryan') ||
    lowerName.includes('andrew') ||
    lowerName.includes('ava') ||
    lowerName.includes('emma') ||
    lowerName.includes('brian') ||
    lowerName.includes('hsiaochen') ||
    lowerName.includes('yunxi') ||
    lowerName.includes('xiaoxiao') ||
    lowerName.includes('nanami')
  ) {
    score += 45;
  }
  if (
    lowerName.includes('enhanced') ||
    lowerName.includes('premium') ||
    lowerName.includes('samantha') ||
    lowerName.includes('daniel') ||
    lowerName.includes('karen') ||
    lowerName.includes('meijia') ||
    lowerName.includes('tingting') ||
    lowerName.includes('kyoko')
  ) {
    score += 30;
  }
  if (!voice.localService) {
    score += 15;
  }
  if (lowerName.includes('espeak') || lowerName.includes('compact')) {
    score -= 60;
  }

  return score;
}

function pickMatchingVoice(
  available: SpeechSynthesisVoice[],
  bcp47: string,
  preferredName?: string
): SpeechSynthesisVoice | undefined {
  if (preferredName) {
    const exactNamed = available.find((v) => v.name === preferredName);
    if (exactNamed) return exactNamed;
  }

  const ranked = [...available]
    .map((voice) => ({ voice, score: scoreVoiceNaturalness(voice, bcp47) }))
    .filter((entry) => entry.score > -500)
    .sort((a, b) => b.score - a.score);

  return ranked[0]?.voice;
}

function applyPreservesPitch(audio: HTMLAudioElement): void {
  const extended = audio as HTMLAudioElement & {
    preservesPitch?: boolean;
    mozPreservesPitch?: boolean;
    webkitPreservesPitch?: boolean;
  };
  if ('preservesPitch' in extended) extended.preservesPitch = true;
  if ('mozPreservesPitch' in extended) extended.mozPreservesPitch = true;
  if ('webkitPreservesPitch' in extended) extended.webkitPreservesPitch = true;
}

function concatUint8Arrays(chunks: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const chunk of chunks) {
    total += chunk.byteLength;
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged;
}

export function useSpeechSynthesis({
  engine,
  language,
  speechRate,
  browserVoiceName,
  errorMessages,
  geminiSettings,
  cloudSettings,
  onQueueComplete,
}: UseSpeechSynthesisOptions) {
  const [isSupported, setIsSupported] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isSynthesizing, setIsSynthesizing] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [error, setError] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const pcmPlayerRef = useRef<GaplessPcmStreamPlayer | null>(null);
  const fetchedAudioBaseSpeedRef = useRef<number>(1.0);
  const objectUrlRef = useRef<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const sessionIdRef = useRef(0);
  const queueRef = useRef<QueuedSentence[]>([]);
  const isPlayingQueueRef = useRef(false);
  const streamCompletedRef = useRef(true);
  const anyItemEnqueuedRef = useRef(false);
  const hasPlayedAudioInSessionRef = useRef(false);
  const activeStreamingMessageIdRef = useRef<string | undefined>(undefined);
  const activeStreamingOptionsRef = useRef<SpeakOptions | undefined>(undefined);
  const preloadedResponsesRef = useRef<Map<string, Promise<Response>>>(new Map());

  const browserUtteranceStateRef = useRef<ActiveBrowserUtteranceState | null>(null);
  const resolveBrowserSegmentRef = useRef<(() => void) | null>(null);
  const restartingForRateRef = useRef(false);

  const engineRef = useRef(engine);
  const languageRef = useRef(language);
  const speechRateRef = useRef(clampSpeechRate(speechRate));
  const browserVoiceNameRef = useRef(browserVoiceName);
  const errorMessagesRef = useRef(errorMessages);
  const geminiSettingsRef = useRef(geminiSettings);
  const cloudSettingsRef = useRef(cloudSettings);
  const onQueueCompleteRef = useRef(onQueueComplete);

  useEffect(() => {
    engineRef.current = engine;
  }, [engine]);

  useEffect(() => {
    languageRef.current = language;
  }, [language]);

  useEffect(() => {
    browserVoiceNameRef.current = browserVoiceName;
  }, [browserVoiceName]);

  useEffect(() => {
    errorMessagesRef.current = errorMessages;
  }, [errorMessages]);

  useEffect(() => {
    geminiSettingsRef.current = geminiSettings;
  }, [geminiSettings]);

  useEffect(() => {
    cloudSettingsRef.current = cloudSettings;
  }, [cloudSettings]);

  useEffect(() => {
    onQueueCompleteRef.current = onQueueComplete;
  }, [onQueueComplete]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (engine === 'cloud' || engine === 'gemini') {
      setIsSupported(typeof Audio !== 'undefined');
      return;
    }

    const supported = 'speechSynthesis' in window;
    setIsSupported(supported);
    if (!supported) return;

    const loadVoices = () => {
      const list = window.speechSynthesis.getVoices();
      if (list.length > 0) {
        setVoices(list);
      }
    };

    loadVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', loadVoices);
    };
  }, [engine]);

  const getPcmPlayer = useCallback((): GaplessPcmStreamPlayer | null => {
    if (typeof window === 'undefined') return null;
    if (!pcmPlayerRef.current) {
      pcmPlayerRef.current = new GaplessPcmStreamPlayer();
    }
    return pcmPlayerRef.current;
  }, []);

  const unlockAudio = useCallback(() => {
    getPcmPlayer()?.unlock();
  }, [getPcmPlayer]);

  const cleanupCurrentAudioElement = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.pause();
      audioRef.current.src = '';
      audioRef.current = null;
    }
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  }, []);

  const stop = useCallback(() => {
    sessionIdRef.current += 1;
    queueRef.current = [];
    isPlayingQueueRef.current = false;
    streamCompletedRef.current = true;
    anyItemEnqueuedRef.current = false;
    hasPlayedAudioInSessionRef.current = false;
    preloadedResponsesRef.current.clear();
    browserUtteranceStateRef.current = null;
    if (resolveBrowserSegmentRef.current) {
      const resolve = resolveBrowserSegmentRef.current;
      resolveBrowserSegmentRef.current = null;
      resolve();
    }
    restartingForRateRef.current = false;

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }

    pcmPlayerRef.current?.stop();
    cleanupCurrentAudioElement();

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }

    setIsSpeaking(false);
    setIsSynthesizing(false);
    setSpeakingMessageId(null);
  }, [cleanupCurrentAudioElement]);

  const ensureSessionAbortSignal = useCallback((): AbortSignal => {
    if (!abortControllerRef.current || abortControllerRef.current.signal.aborted) {
      abortControllerRef.current = new AbortController();
    }
    return abortControllerRef.current.signal;
  }, []);

  const fetchNeuralResponse = useCallback(
    async (
      text: string,
      activeEngine: 'gemini' | 'cloud',
      effectiveRate: number,
      signal: AbortSignal
    ): Promise<Response> => {
      const payload =
        activeEngine === 'gemini'
          ? {
              engine: 'gemini' as const,
              stream: true,
              text: text.slice(0, 4000),
              voice: geminiSettingsRef.current?.voice || 'Kore',
              model: geminiSettingsRef.current?.model || 'gemini-2.5-flash-preview-tts',
              geminiBaseUrl: geminiSettingsRef.current?.baseUrl,
              geminiApiKey: geminiSettingsRef.current?.apiKey,
              fallbackProviderApiKey: geminiSettingsRef.current?.fallbackProviderApiKey,
            }
          : {
              engine: 'cloud' as const,
              text: text.slice(0, 4000),
              voice: cloudSettingsRef.current?.voice || 'alloy',
              model: cloudSettingsRef.current?.model || 'gpt-4o-mini-tts',
              speed: effectiveRate,
              cloudBaseUrl: cloudSettingsRef.current?.baseUrl,
              cloudApiKey: cloudSettingsRef.current?.apiKey,
              fallbackProviderApiKey: cloudSettingsRef.current?.fallbackProviderApiKey,
            };

      const res = await fetch('/api/voice/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal,
      });

      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(
          data.error || `${errorMessagesRef.current.cloudTtsFailed} (${res.status})`
        );
      }
      return res;
    },
    []
  );

  const playBrowserSegment = useCallback(
    (
      textToSpeak: string,
      charOffset: number,
      fullText: string,
      bcp47: string,
      effectiveRate: number,
      messageId: string | undefined,
      preferredVoiceName: string | undefined,
      rateOverride: number | undefined,
      sessionId: number,
      onSegmentStart: () => void,
      onSegmentDone: () => void,
      onSegmentError: (errMsg: string) => void
    ) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        onSegmentError(errorMessagesRef.current.ttsUnsupported);
        return;
      }

      const utterance = new SpeechSynthesisUtterance(textToSpeak);
      utterance.rate = effectiveRate;
      utterance.lang = bcp47;

      const available = window.speechSynthesis.getVoices();
      const chosen = pickMatchingVoice(available, bcp47, preferredVoiceName);
      if (chosen) {
        utterance.voice = chosen;
      }

      browserUtteranceStateRef.current = {
        fullText,
        charOffset,
        lastRelativeCharIndex: 0,
        messageId,
        bcp47,
        preferredVoiceName,
        rateOverride,
      };

      utterance.onstart = () => {
        if (restartingForRateRef.current || sessionIdRef.current !== sessionId) return;
        onSegmentStart();
      };

      utterance.onboundary = (event) => {
        if (sessionIdRef.current !== sessionId || !browserUtteranceStateRef.current) return;
        if (typeof event.charIndex === 'number' && event.charIndex >= 0) {
          browserUtteranceStateRef.current.lastRelativeCharIndex = event.charIndex;
        }
      };

      utterance.onend = () => {
        if (restartingForRateRef.current || sessionIdRef.current !== sessionId) {
          return;
        }
        browserUtteranceStateRef.current = null;
        onSegmentDone();
      };

      utterance.onerror = (event) => {
        if (restartingForRateRef.current || sessionIdRef.current !== sessionId) {
          return;
        }
        browserUtteranceStateRef.current = null;
        if (event.error === 'canceled' || event.error === 'interrupted') {
          return;
        }
        onSegmentError(errorMessagesRef.current.ttsError(event.error));
      };

      window.speechSynthesis.speak(utterance);
    },
    []
  );

  const finalizeQueueIfDone = useCallback(async (sessionId: number) => {
    if (sessionIdRef.current !== sessionId) return;
    if (queueRef.current.length > 0 || !streamCompletedRef.current) {
      isPlayingQueueRef.current = false;
      return;
    }

    // Allow scheduled PCM audio chunks to finish playing out cleanly before firing completion.
    await pcmPlayerRef.current?.waitForDrain();
    if (sessionIdRef.current !== sessionId) return;

    if (queueRef.current.length > 0 || !streamCompletedRef.current) {
      isPlayingQueueRef.current = false;
      return;
    }

    isPlayingQueueRef.current = false;
    hasPlayedAudioInSessionRef.current = false;
    setIsSpeaking(false);
    setIsSynthesizing(false);
    setSpeakingMessageId(null);

    if (anyItemEnqueuedRef.current) {
      onQueueCompleteRef.current?.();
    }
  }, []);

  const drainQueueRef = useRef<(sessionId: number) => Promise<void>>(async () => {});

  const preloadNeuralResponse = useCallback(
    (
      item: QueuedSentence,
      activeEngine: 'gemini' | 'cloud',
      sessionId: number
    ): Promise<Response> => {
      const cacheKey = `${sessionId}:${activeEngine}:${item.text}`;
      const existing = preloadedResponsesRef.current.get(cacheKey);
      if (existing) {
        return existing;
      }

      const signal = ensureSessionAbortSignal();
      const effectiveRate = clampSpeechRate(item.rateOverride ?? speechRateRef.current);
      const resPromise = fetchNeuralResponse(item.text, activeEngine, effectiveRate, signal);
      resPromise.catch(() => {
        // Consumed when the queued item becomes active; prevent unhandled rejections.
      });

      preloadedResponsesRef.current.set(cacheKey, resPromise);
      return resPromise;
    },
    [ensureSessionAbortSignal, fetchNeuralResponse]
  );

  const prefetchAhead = useCallback(
    (sessionId: number, count = 3) => {
      const activeEngine = engineRef.current;
      if (activeEngine === 'browser' || sessionIdRef.current !== sessionId) return;

      const items = queueRef.current.slice(0, count);
      for (const item of items) {
        void preloadNeuralResponse(item, activeEngine, sessionId);
      }
    },
    [preloadNeuralResponse]
  );

  const speakBrowserFallbackSegment = useCallback(
    async (
      item: QueuedSentence,
      sessionId: number
    ): Promise<void> => {
      const targetLang = normalizeInterviewLanguage(
        item.languageOverride ?? languageRef.current
      );
      const bcp47 = INTERVIEW_LANGUAGE_META[targetLang].bcp47;
      const effectiveRate = clampSpeechRate(item.rateOverride ?? speechRateRef.current);
      const preferredVoiceName =
        item.languageOverride && item.languageOverride !== languageRef.current
          ? undefined
          : browserVoiceNameRef.current;

      await new Promise<void>((resolve) => {
        resolveBrowserSegmentRef.current = () => {
          resolveBrowserSegmentRef.current = null;
          resolve();
        };
        playBrowserSegment(
          item.text,
          0,
          item.text,
          bcp47,
          effectiveRate,
          item.messageId,
          preferredVoiceName,
          item.rateOverride,
          sessionId,
          () => {
            hasPlayedAudioInSessionRef.current = true;
            setIsSynthesizing(false);
            setIsSpeaking(true);
          },
          () => resolveBrowserSegmentRef.current?.(),
          (errMsg) => {
            setError(errMsg);
            resolveBrowserSegmentRef.current?.();
          }
        );
      });
    },
    [playBrowserSegment]
  );

  const playNextItemWithPrefetch = useCallback(
    async (sessionId: number): Promise<void> => {
      if (sessionIdRef.current !== sessionId) {
        isPlayingQueueRef.current = false;
        return;
      }

      const nextItem = queueRef.current.shift();
      if (!nextItem) {
        await finalizeQueueIfDone(sessionId);
        return;
      }

      isPlayingQueueRef.current = true;
      setSpeakingMessageId(nextItem.messageId ?? null);

      const activeEngine = engineRef.current;
      const effectiveRate = clampSpeechRate(nextItem.rateOverride ?? speechRateRef.current);

      if (activeEngine === 'browser') {
        if (!hasPlayedAudioInSessionRef.current) {
          setIsSynthesizing(true);
        }
        await speakBrowserFallbackSegment(nextItem, sessionId);
        if (sessionIdRef.current === sessionId) {
          await drainQueueRef.current(sessionId);
        }
        return;
      }

      const cacheKey = `${sessionId}:${activeEngine}:${nextItem.text}`;
      const responsePromise = preloadNeuralResponse(nextItem, activeEngine, sessionId);
      preloadedResponsesRef.current.delete(cacheKey);

      // Launch parallel HTTP synthesis for the next queued sentences immediately.
      prefetchAhead(sessionId, 3);

      const canFallbackToBrowser =
        typeof window !== 'undefined' && 'speechSynthesis' in window;
      let audioStartedForClip = false;
      let watchdogTimer: number | null = null;
      let timedOut = false;

      try {
        if (!hasPlayedAudioInSessionRef.current) {
          setIsSynthesizing(true);
        }

        const res = canFallbackToBrowser
          ? await Promise.race([
              responsePromise,
              new Promise<never>((_, reject) => {
                watchdogTimer = window.setTimeout(() => {
                  timedOut = true;
                  reject(new Error('TTS_WATCHDOG_TIMEOUT'));
                }, FIRST_AUDIO_WATCHDOG_MS);
              }),
            ])
          : await responsePromise;

        if (watchdogTimer !== null) {
          window.clearTimeout(watchdogTimer);
          watchdogTimer = null;
        }

        if (sessionIdRef.current !== sessionId) {
          return;
        }

        const contentType = res.headers.get('content-type') || '';
        const isPcmStream =
          activeEngine === 'gemini' &&
          isRawPcmMimeType(contentType) &&
          Boolean(res.body);
        const useDirectWebAudioPcm =
          isPcmStream && Math.abs(effectiveRate - 1.0) <= 0.07;

        if (useDirectWebAudioPcm && res.body) {
          const player = getPcmPlayer();
          if (player) {
            if (!hasPlayedAudioInSessionRef.current) {
              player.beginTurn();
            } else {
              player.resetCarry();
            }

            const reader = res.body.getReader();
            let gotAnyAudioByte = false;

            while (true) {
              const readPromise = reader.read();
              const readResult =
                !gotAnyAudioByte && canFallbackToBrowser
                  ? await Promise.race([
                      readPromise,
                      new Promise<never>((_, reject) => {
                        watchdogTimer = window.setTimeout(() => {
                          timedOut = true;
                          reject(new Error('TTS_WATCHDOG_TIMEOUT'));
                        }, FIRST_AUDIO_WATCHDOG_MS);
                      }),
                    ])
                  : await readPromise;

              if (watchdogTimer !== null) {
                window.clearTimeout(watchdogTimer);
                watchdogTimer = null;
              }

              if (sessionIdRef.current !== sessionId) {
                void reader.cancel().catch(() => {});
                return;
              }

              if (readResult.done) break;
              if (readResult.value && readResult.value.byteLength > 0) {
                gotAnyAudioByte = true;
                player.enqueuePcmBytes(
                  readResult.value,
                  clampSpeechRate(nextItem.rateOverride ?? speechRateRef.current),
                  () => {
                    audioStartedForClip = true;
                    hasPlayedAudioInSessionRef.current = true;
                    setIsSynthesizing(false);
                    setIsSpeaking(true);
                  }
                );
              }
            }

            if (!gotAnyAudioByte) {
              throw new Error(errorMessagesRef.current.cloudTtsFailed);
            }

            // Stream finished downloading: immediately pipeline into next sentence with 0ms gap!
            if (sessionIdRef.current === sessionId) {
              await drainQueueRef.current(sessionId);
            }
            return;
          }
        }

        // Rate-shifted pitch-preserving <audio> path (e.g. 0.8x slow mode or Cloud MP3)
        let audioBlob: Blob;
        if (isPcmStream && res.body) {
          const reader = res.body.getReader();
          const byteChunks: Uint8Array[] = [];
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (sessionIdRef.current !== sessionId) {
              void reader.cancel().catch(() => {});
              return;
            }
            if (value && value.byteLength > 0) {
              byteChunks.push(value);
            }
          }
          const rawPcm = concatUint8Arrays(byteChunks);
          const trimmed = trimPcmSilence(rawPcm, contentType);
          const wav = wrapPcmAsWav(trimmed, contentType);
          const wavCopy = new Uint8Array(wav.byteLength);
          wavCopy.set(wav);
          audioBlob = new Blob([wavCopy.buffer], { type: 'audio/wav' });
        } else {
          audioBlob = await res.blob();
        }

        if (sessionIdRef.current !== sessionId) {
          return;
        }

        await pcmPlayerRef.current?.waitForDrain();
        if (sessionIdRef.current !== sessionId) {
          return;
        }

        cleanupCurrentAudioElement();
        const url = URL.createObjectURL(audioBlob);
        objectUrlRef.current = url;

        const audio = new Audio(url);
        audio.preload = 'auto';
        audioRef.current = audio;
        const baseSpeed = activeEngine === 'gemini' ? 1.0 : effectiveRate;
        fetchedAudioBaseSpeedRef.current = baseSpeed;
        applyPreservesPitch(audio);
        audio.playbackRate = clampSpeechRate(
          (nextItem.rateOverride ?? speechRateRef.current) / baseSpeed
        );

        await new Promise<void>((resolve) => {
          audio.onended = () => {
            cleanupCurrentAudioElement();
            resolve();
          };
          audio.onerror = () => {
            cleanupCurrentAudioElement();
            setError(errorMessagesRef.current.audioPlayFailed);
            resolve();
          };
          audio
            .play()
            .then(() => {
              audioStartedForClip = true;
              hasPlayedAudioInSessionRef.current = true;
              setIsSynthesizing(false);
              setIsSpeaking(true);
            })
            .catch((playErr) => {
              if ((playErr as { name?: string })?.name !== 'AbortError') {
                setError(
                  playErr instanceof Error
                    ? playErr.message
                    : errorMessagesRef.current.audioPlayFailed
                );
              }
              cleanupCurrentAudioElement();
              resolve();
            });
        });

        if (sessionIdRef.current === sessionId) {
          await drainQueueRef.current(sessionId);
        }
      } catch (err) {
        if (watchdogTimer !== null) {
          window.clearTimeout(watchdogTimer);
          watchdogTimer = null;
        }
        setIsSynthesizing(false);

        if (
          ((err as { name?: string })?.name === 'AbortError' && !timedOut) ||
          sessionIdRef.current !== sessionId
        ) {
          return;
        }

        // Fail-safe: fall back seamlessly to built-in browser neural voice if neural TTS stalls/errors.
        if (!audioStartedForClip && canFallbackToBrowser) {
          await speakBrowserFallbackSegment(nextItem, sessionId);
          if (sessionIdRef.current === sessionId) {
            await drainQueueRef.current(sessionId);
          }
          return;
        }

        setError(
          err instanceof Error ? err.message : errorMessagesRef.current.cloudTtsFailed
        );
        await drainQueueRef.current(sessionId);
      }
    },
    [
      cleanupCurrentAudioElement,
      finalizeQueueIfDone,
      getPcmPlayer,
      prefetchAhead,
      preloadNeuralResponse,
      speakBrowserFallbackSegment,
    ]
  );

  useEffect(() => {
    drainQueueRef.current = playNextItemWithPrefetch;
  }, [playNextItemWithPrefetch]);

  // Apply live speed changes mid-playback cleanly across all engines.
  useEffect(() => {
    const newRate = clampSpeechRate(speechRate);
    speechRateRef.current = newRate;

    pcmPlayerRef.current?.setPlaybackRate(newRate);

    if (audioRef.current) {
      applyPreservesPitch(audioRef.current);
      audioRef.current.playbackRate = clampSpeechRate(
        newRate / (fetchedAudioBaseSpeedRef.current || 1.0)
      );
      return;
    }

    const activeBrowser = browserUtteranceStateRef.current;
    if (
      activeBrowser &&
      engineRef.current === 'browser' &&
      typeof window !== 'undefined' &&
      'speechSynthesis' in window
    ) {
      const nextOffset = activeBrowser.charOffset + activeBrowser.lastRelativeCharIndex;
      const remaining = activeBrowser.fullText.slice(nextOffset).trimStart();
      if (!remaining) return;

      queueRef.current.unshift({
        text: remaining,
        messageId: activeBrowser.messageId,
        rateOverride: newRate,
      });
      browserUtteranceStateRef.current = null;

      restartingForRateRef.current = true;
      window.speechSynthesis.cancel();
      restartingForRateRef.current = false;

      resolveBrowserSegmentRef.current?.();
    }
  }, [speechRate]);

  const speak = useCallback(
    async (rawText: string, messageId?: string, options?: SpeakOptions) => {
      stop();
      setError(null);
      unlockAudio();

      let chunks: string[];
      if (engineRef.current === 'browser') {
        const rawSentences = splitIntoSpeakableSentences(rawText);
        chunks = coalesceSpeakableChunks(rawSentences, 220);
      } else {
        chunks = splitIntoBalancedSpeechChunks(rawText, 55, 130);
      }

      if (chunks.length === 0) return;

      const sessionId = sessionIdRef.current;
      streamCompletedRef.current = true;
      anyItemEnqueuedRef.current = true;
      queueRef.current = chunks.map((sentence) => ({
        text: sentence,
        messageId,
        rateOverride: options?.rateOverride,
        languageOverride: options?.languageOverride,
      }));

      if (chunks.length > 1 && engineRef.current !== 'browser') {
        prefetchAhead(sessionId, 3);
      }

      await drainQueueRef.current(sessionId);
    },
    [prefetchAhead, stop, unlockAudio]
  );

  const beginStreamingSpeech = useCallback(
    (messageId?: string, options?: SpeakOptions) => {
      stop();
      setError(null);
      unlockAudio();
      streamCompletedRef.current = false;
      anyItemEnqueuedRef.current = false;
      activeStreamingMessageIdRef.current = messageId;
      activeStreamingOptionsRef.current = options;
      setSpeakingMessageId(messageId ?? null);
    },
    [stop, unlockAudio]
  );

  const enqueueStreamingSentence = useCallback(
    (rawSentence: string) => {
      const cleaned = cleanTextForSpeech(rawSentence);
      if (!cleaned) return;

      anyItemEnqueuedRef.current = true;
      queueRef.current.push({
        text: cleaned,
        messageId: activeStreamingMessageIdRef.current,
        rateOverride: activeStreamingOptionsRef.current?.rateOverride,
        languageOverride: activeStreamingOptionsRef.current?.languageOverride,
      });

      const sessionId = sessionIdRef.current;
      if (!isPlayingQueueRef.current) {
        void drainQueueRef.current(sessionId);
      } else {
        prefetchAhead(sessionId, 3);
      }
    },
    [prefetchAhead]
  );

  const finishStreamingSpeech = useCallback(() => {
    streamCompletedRef.current = true;
    const sessionId = sessionIdRef.current;
    if (!isPlayingQueueRef.current && queueRef.current.length === 0) {
      void finalizeQueueIfDone(sessionId);
    }
  }, [finalizeQueueIfDone]);

  useEffect(() => {
    return () => {
      stop();
      pcmPlayerRef.current?.dispose();
      pcmPlayerRef.current = null;
    };
  }, [stop]);

  return {
    isSupported,
    isSpeaking,
    isSynthesizing,
    speakingMessageId,
    voices,
    error,
    clearError: () => setError(null),
    unlockAudio,
    speak,
    beginStreamingSpeech,
    enqueueStreamingSentence,
    finishStreamingSpeech,
    stop,
  };
}
