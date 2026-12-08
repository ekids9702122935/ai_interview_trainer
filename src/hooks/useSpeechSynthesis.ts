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
  splitIntoBalancedSpeechChunks,
  splitIntoSpeakableSentences,
} from '@/lib/voice/audio-utils';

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

interface PreloadedAudioClip {
  url: string;
  audio: HTMLAudioElement;
  baseSpeed: number;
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
  const fetchedAudioBaseSpeedRef = useRef<number>(1.0);
  const objectUrlRef = useRef<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const sessionIdRef = useRef(0);
  const queueRef = useRef<QueuedSentence[]>([]);
  const isPlayingQueueRef = useRef(false);
  const streamCompletedRef = useRef(true);
  const anyItemEnqueuedRef = useRef(false);
  const activeStreamingMessageIdRef = useRef<string | undefined>(undefined);
  const activeStreamingOptionsRef = useRef<SpeakOptions | undefined>(undefined);
  const preloadedAudioRef = useRef<Map<string, Promise<PreloadedAudioClip>>>(new Map());
  const preloadedUrlsRef = useRef<Set<string>>(new Set());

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

  const cleanupAllPreloaded = useCallback(() => {
    preloadedAudioRef.current.clear();
    for (const url of preloadedUrlsRef.current) {
      URL.revokeObjectURL(url);
    }
    preloadedUrlsRef.current.clear();
  }, []);

  const stop = useCallback(() => {
    sessionIdRef.current += 1;
    queueRef.current = [];
    isPlayingQueueRef.current = false;
    streamCompletedRef.current = true;
    anyItemEnqueuedRef.current = false;
    cleanupAllPreloaded();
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

    cleanupCurrentAudioElement();

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }

    setIsSpeaking(false);
    setIsSynthesizing(false);
    setSpeakingMessageId(null);
  }, [cleanupAllPreloaded, cleanupCurrentAudioElement]);

  const ensureSessionAbortSignal = useCallback((): AbortSignal => {
    if (!abortControllerRef.current || abortControllerRef.current.signal.aborted) {
      abortControllerRef.current = new AbortController();
    }
    return abortControllerRef.current.signal;
  }, []);

  const fetchNeuralAudioBlob = useCallback(
    (
      text: string,
      activeEngine: 'gemini' | 'cloud',
      effectiveRate: number,
      signal: AbortSignal
    ): Promise<Blob> => {
      const payload =
        activeEngine === 'gemini'
          ? {
              engine: 'gemini' as const,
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

      return fetch('/api/voice/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal,
      }).then(async (res) => {
        if (!res.ok) {
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(
            data.error || `${errorMessagesRef.current.cloudTtsFailed} (${res.status})`
          );
        }
        return res.blob();
      });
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

  const finalizeQueueIfDone = useCallback((sessionId: number) => {
    if (sessionIdRef.current !== sessionId) return;
    if (queueRef.current.length > 0 || !streamCompletedRef.current) {
      isPlayingQueueRef.current = false;
      return;
    }

    isPlayingQueueRef.current = false;
    setIsSpeaking(false);
    setIsSynthesizing(false);
    setSpeakingMessageId(null);

    if (anyItemEnqueuedRef.current) {
      onQueueCompleteRef.current?.();
    }
  }, []);

  const drainQueueRef = useRef<(sessionId: number) => Promise<void>>(async () => {});

  const preloadNeuralClip = useCallback(
    (
      item: QueuedSentence,
      activeEngine: 'gemini' | 'cloud',
      sessionId: number
    ): Promise<PreloadedAudioClip> => {
      const cacheKey = `${sessionId}:${activeEngine}:${item.text}`;
      const existing = preloadedAudioRef.current.get(cacheKey);
      if (existing) {
        return existing;
      }

      const signal = ensureSessionAbortSignal();
      const effectiveRate = clampSpeechRate(item.rateOverride ?? speechRateRef.current);
      const baseSpeed = activeEngine === 'gemini' ? 1.0 : effectiveRate;

      const clipPromise = fetchNeuralAudioBlob(item.text, activeEngine, effectiveRate, signal).then(
        (blob) => {
          if (signal.aborted || sessionIdRef.current !== sessionId) {
            throw new DOMException('Aborted', 'AbortError');
          }
          const url = URL.createObjectURL(blob);
          preloadedUrlsRef.current.add(url);
          const audio = new Audio(url);
          audio.preload = 'auto';
          applyPreservesPitch(audio);
          audio.load();
          return { url, audio, baseSpeed };
        }
      );

      clipPromise.catch(() => {
        // Consumed when the queued item becomes active; prevent unhandled rejections here.
      });

      preloadedAudioRef.current.set(cacheKey, clipPromise);
      return clipPromise;
    },
    [ensureSessionAbortSignal, fetchNeuralAudioBlob]
  );

  const prefetchAhead = useCallback(
    (sessionId: number, count = 2) => {
      const activeEngine = engineRef.current;
      if (activeEngine === 'browser' || sessionIdRef.current !== sessionId) return;

      const items = queueRef.current.slice(0, count);
      for (const item of items) {
        void preloadNeuralClip(item, activeEngine, sessionId);
      }
    },
    [preloadNeuralClip]
  );

  const playNextItemWithPrefetch = useCallback(
    async (sessionId: number): Promise<void> => {
      if (sessionIdRef.current !== sessionId) {
        isPlayingQueueRef.current = false;
        return;
      }

      const nextItem = queueRef.current.shift();
      if (!nextItem) {
        cleanupAllPreloaded();
        finalizeQueueIfDone(sessionId);
        return;
      }

      isPlayingQueueRef.current = true;
      setIsSpeaking(true);
      setSpeakingMessageId(nextItem.messageId ?? null);

      const activeEngine = engineRef.current;
      const targetLang = normalizeInterviewLanguage(
        nextItem.languageOverride ?? languageRef.current
      );
      const bcp47 = INTERVIEW_LANGUAGE_META[targetLang].bcp47;
      const effectiveRate = clampSpeechRate(nextItem.rateOverride ?? speechRateRef.current);

      if (activeEngine === 'browser') {
        const preferredVoiceName =
          nextItem.languageOverride && nextItem.languageOverride !== languageRef.current
            ? undefined
            : browserVoiceNameRef.current;

        await new Promise<void>((resolve) => {
          resolveBrowserSegmentRef.current = () => {
            resolveBrowserSegmentRef.current = null;
            resolve();
          };
          playBrowserSegment(
            nextItem.text,
            0,
            nextItem.text,
            bcp47,
            effectiveRate,
            nextItem.messageId,
            preferredVoiceName,
            nextItem.rateOverride,
            sessionId,
            () => resolveBrowserSegmentRef.current?.(),
            (errMsg) => {
              setError(errMsg);
              resolveBrowserSegmentRef.current?.();
            }
          );
        });

        if (sessionIdRef.current === sessionId) {
          await drainQueueRef.current(sessionId);
        }
        return;
      }

      const cacheKey = `${sessionId}:${activeEngine}:${nextItem.text}`;
      const clipPromise = preloadNeuralClip(nextItem, activeEngine, sessionId);
      preloadedAudioRef.current.delete(cacheKey);

      // Immediately preload up to the next 3 queued chunks in parallel while clip 1 fetches/plays.
      prefetchAhead(sessionId, 3);

      try {
        setIsSynthesizing(true);
        const clip = await clipPromise;
        setIsSynthesizing(false);

        if (sessionIdRef.current !== sessionId) {
          return;
        }

        cleanupCurrentAudioElement();
        preloadedUrlsRef.current.delete(clip.url);
        objectUrlRef.current = clip.url;

        const audio = clip.audio;
        audioRef.current = audio;
        fetchedAudioBaseSpeedRef.current = clip.baseSpeed;
        applyPreservesPitch(audio);
        audio.playbackRate = clampSpeechRate(
          (nextItem.rateOverride ?? speechRateRef.current) / clip.baseSpeed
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
          audio.play().catch((playErr) => {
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
        setIsSynthesizing(false);
        if (
          (err as { name?: string })?.name === 'AbortError' ||
          sessionIdRef.current !== sessionId
        ) {
          return;
        }
        setError(
          err instanceof Error ? err.message : errorMessagesRef.current.cloudTtsFailed
        );
        await drainQueueRef.current(sessionId);
      }
    },
    [
      cleanupAllPreloaded,
      cleanupCurrentAudioElement,
      finalizeQueueIfDone,
      playBrowserSegment,
      prefetchAhead,
      preloadNeuralClip,
    ]
  );

  useEffect(() => {
    drainQueueRef.current = playNextItemWithPrefetch;
  }, [playNextItemWithPrefetch]);

  // Apply live speed changes mid-playback cleanly across all engines.
  useEffect(() => {
    const newRate = clampSpeechRate(speechRate);
    speechRateRef.current = newRate;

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

      let chunks: string[];
      if (engineRef.current === 'browser') {
        const rawSentences = splitIntoSpeakableSentences(rawText);
        chunks = coalesceSpeakableChunks(rawSentences, 260);
      } else {
        chunks = splitIntoBalancedSpeechChunks(rawText, 135, 220);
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
    [prefetchAhead, stop]
  );

  const beginStreamingSpeech = useCallback(
    (messageId?: string, options?: SpeakOptions) => {
      stop();
      setError(null);
      streamCompletedRef.current = false;
      anyItemEnqueuedRef.current = false;
      activeStreamingMessageIdRef.current = messageId;
      activeStreamingOptionsRef.current = options;
      setSpeakingMessageId(messageId ?? null);
    },
    [stop]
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
        // Start fetching & decoding newly streamed chunks in parallel before current clip ends!
        prefetchAhead(sessionId, 3);
      }
    },
    [prefetchAhead]
  );

  const finishStreamingSpeech = useCallback(() => {
    streamCompletedRef.current = true;
    const sessionId = sessionIdRef.current;
    if (!isPlayingQueueRef.current && queueRef.current.length === 0) {
      finalizeQueueIfDone(sessionId);
    }
  }, [finalizeQueueIfDone]);

  useEffect(() => {
    return () => {
      stop();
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
    speak,
    beginStreamingSpeech,
    enqueueStreamingSentence,
    finishStreamingSpeech,
    stop,
  };
}
