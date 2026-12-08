'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Flag,
  Hand,
  Languages,
  Lightbulb,
  Loader2,
  Mic,
  MicOff,
  Minus,
  PhoneCall,
  Plus,
  Send,
  Sparkles,
  Square,
  User,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { InterviewerVideoStage } from '@/components/InterviewerVideoStage';
import { useSpeechRecognition } from '@/hooks/useSpeechRecognition';
import { useSpeechSynthesis } from '@/hooks/useSpeechSynthesis';
import { useVoiceActivityDetector } from '@/hooks/useVoiceActivityDetector';
import {
  DEFAULT_NATIVE_SUPPORT_LANGUAGE,
  INTERVIEW_LANGUAGE_OPTIONS,
} from '@/lib/i18n';
import type { Messages } from '@/lib/i18n/types';
import { parseSseBuffer } from '@/lib/llm/sse-parser';
import {
  type InterviewerAvatarState,
  getInterviewerPersona,
} from '@/lib/interview/personas';
import {
  STAGE_DEFAULT_VOICES,
  getEffectiveStages,
} from '@/lib/interview/stages';
import { formatDuration } from '@/lib/text-utils';
import {
  extractCompleteSentencesFromBuffer,
  extractEarlyClauseFromBuffer,
  measureSpokenUnits,
  normalizeForContinuousSpeech,
} from '@/lib/voice/audio-utils';
import { playCallSound } from '@/lib/voice/call-sfx';
import { analyzeCandidateInputLanguage } from '@/lib/voice/language-detect';
import type {
  ChatMessage,
  ExpressHelperResult,
  InterviewConfig,
  InterviewLanguage,
  ProviderConfig,
  SavedPhrase,
  SpeechTranscriptMeta,
  VoiceSettings,
} from '@/lib/types';

interface InterviewRoomProps {
  interviewConfig: InterviewConfig;
  providerConfig: ProviderConfig;
  voiceSettings: VoiceSettings;
  messages: ChatMessage[];
  elapsedSeconds: number;
  isEvaluating: boolean;
  i18n: Messages;
  savedPhrases: SavedPhrase[];
  onMessagesChange: (updater: (prev: ChatMessage[]) => ChatMessage[]) => void;
  onVoiceSettingsChange: (next: VoiceSettings) => void;
  onInterviewLanguageChange: (language: InterviewLanguage) => void;
  onToggleNonNativeCoach: (enabled: boolean) => void;
  onSavePhrase: (phrase: Omit<SavedPhrase, 'id' | 'createdAt'>) => void;
  onFinishInterview: () => void;
  onOpenSettings: () => void;
}

function renderInlineFormatting(line: string) {
  const tokens = line.split(/(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g);
  return tokens.map((token, idx) => {
    if (token.startsWith('`') && token.endsWith('`') && token.length >= 2) {
      return (
        <code
          key={idx}
          className="rounded bg-slate-200/70 px-1 py-0.5 font-mono text-[13px] dark:bg-slate-800"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    if (token.startsWith('**') && token.endsWith('**') && token.length >= 4) {
      return (
        <strong key={idx} className="font-semibold">
          {token.slice(2, -2)}
        </strong>
      );
    }
    if (token.startsWith('*') && token.endsWith('*') && token.length >= 2) {
      return (
        <em key={idx} className="italic opacity-90">
          {token.slice(1, -1)}
        </em>
      );
    }
    return <span key={idx}>{token}</span>;
  });
}

function FormattedMessageText({
  text,
  compact = false,
}: {
  text: string;
  compact?: boolean;
}) {
  const lines = text.split('\n');
  return (
    <div className={compact ? 'space-y-1 text-xs leading-relaxed' : 'space-y-1.5 text-sm leading-relaxed'}>
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) {
          return <div key={idx} className="h-1" />;
        }
        if (/^[-*_]{3,}$/.test(trimmed)) {
          return <hr key={idx} className="my-1.5 border-current/15" />;
        }
        const headingMatch = /^#{1,4}\s+(.+)$/.exec(trimmed);
        if (headingMatch) {
          return (
            <p key={idx} className="font-semibold">
              {renderInlineFormatting(headingMatch[1])}
            </p>
          );
        }
        const bulletMatch = /^[-*+]\s+(.+)$/.exec(trimmed);
        if (bulletMatch) {
          return (
            <div key={idx} className="flex gap-1.5 pl-1">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-current opacity-60" />
              <div>{renderInlineFormatting(bulletMatch[1])}</div>
            </div>
          );
        }
        return <p key={idx}>{renderInlineFormatting(line)}</p>;
      })}
    </div>
  );
}

const QUICK_SPEEDS = [0.8, 0.95, 1.1];

export function InterviewRoom({
  interviewConfig,
  providerConfig,
  voiceSettings,
  messages,
  elapsedSeconds,
  isEvaluating,
  i18n,
  savedPhrases,
  onMessagesChange,
  onVoiceSettingsChange,
  onInterviewLanguageChange,
  onToggleNonNativeCoach,
  onSavePhrase,
  onFinishInterview,
  onOpenSettings,
}: InterviewRoomProps) {
  const [inputText, setInputText] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingContent, setStreamingContent] = useState('');
  const [chatError, setChatError] = useState<string | null>(null);
  const [hintText, setHintText] = useState<string | null>(null);
  const [loadingHint, setLoadingHint] = useState(false);

  const [translatingIds, setTranslatingIds] = useState<Record<string, boolean>>({});
  const [hiddenTranslations, setHiddenTranslations] = useState<Record<string, boolean>>({});
  const [coachingIds, setCoachingIds] = useState<Record<string, boolean>>({});
  const [collapsedCoachIds, setCollapsedCoachIds] = useState<Record<string, boolean>>({});

  const [expressOpen, setExpressOpen] = useState(false);
  const [expressInput, setExpressInput] = useState('');
  const [expressLoading, setExpressLoading] = useState(false);
  const [expressResult, setExpressResult] = useState<ExpressHelperResult | null>(null);
  const [expressError, setExpressError] = useState<string | null>(null);

  const [showVideoStage, setShowVideoStage] = useState(true);
  const [sfxEnabled, setSfxEnabled] = useState(true);
  const [isJoiningStage, setIsJoiningStage] = useState(false);
  const [turnAnswerSeconds, setTurnAnswerSeconds] = useState(0);
  const [voiceSyncState, setVoiceSyncState] = useState<{
    msgId: string;
    visibleChars: number;
    released: boolean;
  } | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const hasAutoStartedRef = useRef(false);
  const latestMessagesRef = useRef(messages);
  const inputTextRef = useRef(inputText);
  const accumulatedStreamRef = useRef('');
  const streamCommittedRef = useRef(false);
  const streamRunIdRef = useRef(0);
  const pendingSttMetaRef = useRef<SpeechTranscriptMeta | undefined>(undefined);
  const joiningTimeoutRef = useRef<number | null>(null);
  const sfxEnabledRef = useRef(sfxEnabled);
  const prevListeningRef = useRef(false);
  const activeTurnMsgIdRef = useRef<string | null>(null);
  const voiceSyncFailsafeRef = useRef<number | null>(null);
  const voiceSyncFracRef = useRef(0);
  const voiceSyncTargetTextRef = useRef('');

  const copy = i18n.interview;
  const nonNativeEnabled = Boolean(interviewConfig.nonNativeCoach?.enabled);
  const nativeLanguage =
    interviewConfig.nonNativeCoach?.nativeLanguage ?? DEFAULT_NATIVE_SUPPORT_LANGUAGE;

  const effectiveStages = getEffectiveStages(interviewConfig);
  const [activeStageIndex, setActiveStageIndex] = useState(0);
  const safeStageIndex = Math.max(0, Math.min(effectiveStages.length - 1, activeStageIndex));
  const activeStage = effectiveStages[safeStageIndex];
  const activeStageIndexRef = useRef(safeStageIndex);

  useEffect(() => {
    activeStageIndexRef.current = safeStageIndex;
  }, [safeStageIndex]);

  useEffect(() => {
    latestMessagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    inputTextRef.current = inputText;
  }, [inputText]);

  useEffect(() => {
    sfxEnabledRef.current = sfxEnabled;
  }, [sfxEnabled]);

  useEffect(() => {
    return () => {
      if (joiningTimeoutRef.current !== null) {
        window.clearTimeout(joiningTimeoutRef.current);
      }
      if (voiceSyncFailsafeRef.current !== null) {
        window.clearTimeout(voiceSyncFailsafeRef.current);
      }
    };
  }, []);

  const clearVoiceSync = useCallback(() => {
    if (voiceSyncFailsafeRef.current !== null) {
      window.clearTimeout(voiceSyncFailsafeRef.current);
      voiceSyncFailsafeRef.current = null;
    }
    voiceSyncFracRef.current = 0;
    setVoiceSyncState(null);
  }, []);

  const triggerJoiningTransition = useCallback((kind: 'join' | 'stage') => {
    setIsJoiningStage(true);
    if (sfxEnabledRef.current) {
      playCallSound(kind);
    }
    if (joiningTimeoutRef.current !== null) {
      window.clearTimeout(joiningTimeoutRef.current);
    }
    joiningTimeoutRef.current = window.setTimeout(() => {
      setIsJoiningStage(false);
      joiningTimeoutRef.current = null;
    }, 750);
  }, []);

  const fallbackVoiceKey =
    providerConfig.provider === 'openai' ? providerConfig.apiKey : undefined;
  const fallbackGeminiVoiceKey =
    providerConfig.provider === 'gemini' ? providerConfig.apiKey : undefined;

  const handleTtsQueueCompleteRef = useRef<() => void>(() => {});

  const tts = useSpeechSynthesis({
    engine: voiceSettings.ttsEngine,
    language: interviewConfig.language,
    speechRate: voiceSettings.speechRate,
    browserVoiceName: voiceSettings.browserVoiceName,
    errorMessages: copy.voiceErrors,
    geminiSettings: {
      baseUrl: voiceSettings.geminiTtsBaseUrl,
      apiKey: voiceSettings.geminiTtsApiKey,
      model: voiceSettings.geminiTtsModel,
      voice:
        effectiveStages.length > 1
          ? activeStage.voiceName || STAGE_DEFAULT_VOICES[activeStage.type]
          : voiceSettings.geminiVoice,
      fallbackProviderApiKey: fallbackGeminiVoiceKey,
    },
    cloudSettings: {
      baseUrl: voiceSettings.cloudBaseUrl,
      apiKey: voiceSettings.cloudApiKey,
      model: voiceSettings.cloudTtsModel,
      voice: voiceSettings.cloudVoice,
      fallbackProviderApiKey: fallbackVoiceKey,
    },
    onQueueComplete: () => handleTtsQueueCompleteRef.current(),
  });

  const isPhraseSaved = useCallback(
    (expression: string) => {
      const normalized = expression.trim().toLowerCase();
      return savedPhrases.some(
        (item) =>
          item.expression.trim().toLowerCase() === normalized &&
          item.language === interviewConfig.language
      );
    },
    [interviewConfig.language, savedPhrases]
  );

  const commitPartialInterviewerMessage = useCallback((): ChatMessage[] | null => {
    if (streamCommittedRef.current) return null;
    const partial = accumulatedStreamRef.current.trim();
    if (!partial) return null;

    streamCommittedRef.current = true;
    const curIdx = activeStageIndexRef.current;
    const curStage = effectiveStages[curIdx] ?? effectiveStages[0];
    const aiMsg: ChatMessage = {
      id: `ai-${Date.now()}`,
      role: 'interviewer',
      content: `${partial}${copy.interruptedSuffix}`,
      timestamp: Date.now(),
      stageId: curStage.id,
      stageType: curStage.type,
      stageIndex: curIdx,
      stageTotal: effectiveStages.length,
    };
    const updated = [...latestMessagesRef.current, aiMsg];
    latestMessagesRef.current = updated;
    onMessagesChange(() => updated);
    return updated;
  }, [copy.interruptedSuffix, effectiveStages, onMessagesChange]);

  const handleFinalTranscript = useCallback(
    (transcript: string, meta?: SpeechTranscriptMeta) => {
      if (meta) {
        pendingSttMetaRef.current = meta;
      }
      setInputText((prev) => {
        const separator = prev.trim().length > 0 ? ' ' : '';
        const next = `${prev}${separator}${transcript}`.trimStart();
        inputTextRef.current = next;
        return next;
      });
    },
    []
  );

  const runLanguageCoach = useCallback(
    async (messageId: string, interviewerQuestion: string, candidateAnswer: string) => {
      setCoachingIds((prev) => ({ ...prev, [messageId]: true }));
      try {
        const res = await fetch('/api/interview/language-coach', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            providerConfig,
            interviewConfig,
            interviewerQuestion,
            candidateAnswer,
          }),
        });
        const data = (await res.json()) as {
          feedback?: ChatMessage['languageFeedback'];
          error?: string;
        };
        if (!res.ok || !data.feedback) {
          throw new Error(data.error || copy.coachFailed);
        }
        onMessagesChange((prev) =>
          prev.map((m) =>
            m.id === messageId ? { ...m, languageFeedback: data.feedback } : m
          )
        );
      } catch (err) {
        setChatError(err instanceof Error ? err.message : copy.coachFailed);
      } finally {
        setCoachingIds((prev) => ({ ...prev, [messageId]: false }));
      }
    },
    [copy.coachFailed, interviewConfig, onMessagesChange, providerConfig]
  );

  const requestNextInterviewerTurn = useCallback(
    async (history: ChatMessage[], stageIndexOverride?: number) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const runId = ++streamRunIdRef.current;
      accumulatedStreamRef.current = '';
      streamCommittedRef.current = false;

      const targetStageIdx = Math.max(
        0,
        Math.min(
          effectiveStages.length - 1,
          stageIndexOverride ?? activeStageIndexRef.current
        )
      );
      const targetStage = effectiveStages[targetStageIdx];

      setIsStreaming(true);
      setStreamingContent('');
      setTurnAnswerSeconds(0);
      setChatError(null);

      let accumulated = '';
      const msgId = `ai-${Date.now()}`;
      activeTurnMsgIdRef.current = msgId;
      let spokenOffset = 0;
      let streamingVoiceStarted = false;
      let hasFlushedFirstChunk = false;
      let pendingSpeechChunk = '';

      if (voiceSettings.autoSpeak && voiceSettings.ttsEngine !== 'browser') {
        if (voiceSyncFailsafeRef.current !== null) {
          window.clearTimeout(voiceSyncFailsafeRef.current);
        }
        voiceSyncFracRef.current = 0;
        setVoiceSyncState({ msgId, visibleChars: 0, released: false });
        voiceSyncFailsafeRef.current = window.setTimeout(() => {
          voiceSyncFailsafeRef.current = null;
          setVoiceSyncState(null);
        }, 9500);
      } else {
        clearVoiceSync();
      }

      try {
        const stageCandidateCount = history.filter(
          (m) => m.role === 'candidate' && (m.stageIndex ?? 0) === targetStageIdx
        ).length;
        const currentRound = Math.min(targetStage.rounds, stageCandidateCount + 1);

        const res = await fetch('/api/interview/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            providerConfig,
            interviewConfig,
            messages: history,
            currentRound,
            activeStageIndex: targetStageIdx,
          }),
          signal: controller.signal,
        });

        if (!res.ok || !res.body) {
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(data.error || `${copy.chatRequestFailed} (HTTP ${res.status})`);
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (controller.signal.aborted) break;

          buffer += decoder.decode(value, { stream: true });
          const { events, remainder } = parseSseBuffer(buffer);
          buffer = remainder;

          for (const eventData of events) {
            let parsed: { type?: string; text?: string; error?: string };
            try {
              parsed = JSON.parse(eventData) as {
                type?: string;
                text?: string;
                error?: string;
              };
            } catch {
              continue;
            }

            if (parsed.type === 'delta' && parsed.text) {
              accumulated += parsed.text;
              accumulatedStreamRef.current = accumulated;
              setStreamingContent(accumulated);

              if (voiceSettings.autoSpeak && !controller.signal.aborted) {
                if (!streamingVoiceStarted) {
                  streamingVoiceStarted = true;
                  tts.beginStreamingSpeech(msgId);
                }
                const isBrowserEngine = voiceSettings.ttsEngine === 'browser';
                if (!hasFlushedFirstChunk && !isBrowserEngine && !pendingSpeechChunk) {
                  const early = extractEarlyClauseFromBuffer(accumulated, spokenOffset, 52);
                  if (early.clause) {
                    spokenOffset = early.nextOffset;
                    hasFlushedFirstChunk = true;
                    tts.enqueueStreamingSentence(early.clause);
                  }
                }

                const { sentences, nextOffset } = extractCompleteSentencesFromBuffer(
                  accumulated,
                  spokenOffset
                );
                if (sentences.length > 0) {
                  spokenOffset = nextOffset;
                  const firstChunkMinUnits = isBrowserEngine ? 45 : 26;

                  for (const sentence of sentences) {
                    if (!hasFlushedFirstChunk) {
                      pendingSpeechChunk = normalizeForContinuousSpeech(
                        pendingSpeechChunk ? `${pendingSpeechChunk} ${sentence}` : sentence
                      );
                      if (measureSpokenUnits(pendingSpeechChunk) >= firstChunkMinUnits) {
                        hasFlushedFirstChunk = true;
                        tts.enqueueStreamingSentence(pendingSpeechChunk);
                        pendingSpeechChunk = '';
                      }
                    } else if (isBrowserEngine) {
                      tts.enqueueStreamingSentence(sentence);
                    } else {
                      pendingSpeechChunk = normalizeForContinuousSpeech(
                        pendingSpeechChunk ? `${pendingSpeechChunk} ${sentence}` : sentence
                      );
                      if (measureSpokenUnits(pendingSpeechChunk) >= 105) {
                        tts.enqueueStreamingSentence(pendingSpeechChunk);
                        pendingSpeechChunk = '';
                      }
                    }
                  }
                }
              }
            } else if (parsed.type === 'error') {
              throw new Error(parsed.error || copy.streamError);
            }
          }
        }

        const finalContent = accumulated.trim();
        if (finalContent && !streamCommittedRef.current && !controller.signal.aborted) {
          streamCommittedRef.current = true;
          const aiMsg: ChatMessage = {
            id: msgId,
            role: 'interviewer',
            content: finalContent,
            timestamp: Date.now(),
            stageId: targetStage.id,
            stageType: targetStage.type,
            stageIndex: targetStageIdx,
            stageTotal: effectiveStages.length,
          };
          onMessagesChange((prev) => [...prev, aiMsg]);

          if (voiceSettings.autoSpeak) {
            const remainingTail = accumulated.slice(spokenOffset).trim();
            const finalMerged = normalizeForContinuousSpeech(
              [pendingSpeechChunk, remainingTail].filter(Boolean).join(' ')
            );
            if (!streamingVoiceStarted) {
              void tts.speak(finalContent, msgId);
            } else {
              if (finalMerged) {
                tts.enqueueStreamingSentence(finalMerged);
              }
              tts.finishStreamingSpeech();
            }
          }
        } else if (streamingVoiceStarted && !controller.signal.aborted) {
          tts.finishStreamingSpeech();
        }
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') {
          commitPartialInterviewerMessage();
          return;
        }
        setChatError(err instanceof Error ? err.message : copy.chatRequestFailed);
      } finally {
        if (streamRunIdRef.current === runId) {
          setIsStreaming(false);
          setStreamingContent('');
        }
      }
    },
    [
      clearVoiceSync,
      commitPartialInterviewerMessage,
      copy.chatRequestFailed,
      copy.streamError,
      effectiveStages,
      interviewConfig,
      onMessagesChange,
      providerConfig,
      tts,
      voiceSettings.autoSpeak,
      voiceSettings.ttsEngine,
    ]
  );

  const sendCandidateReply = useCallback(
    async (explicitText?: string) => {
      const content = (explicitText ?? inputTextRef.current).trim();
      if (!content || isEvaluating) return;

      const sttMeta = pendingSttMetaRef.current;
      pendingSttMetaRef.current = undefined;

      tts.unlockAudio();
      tts.stop();
      clearVoiceSync();
      if (isStreaming) {
        abortRef.current?.abort();
      }
      const baseHistory = commitPartialInterviewerMessage() ?? latestMessagesRef.current;

      setHintText(null);
      setInputText('');
      setTurnAnswerSeconds(0);

      const lastInterviewerQuestion =
        [...baseHistory].reverse().find((m) => m.role === 'interviewer')?.content ?? '';

      const languageAlert =
        analyzeCandidateInputLanguage(content, interviewConfig.language, sttMeta) ??
        undefined;

      const curStageIdx = activeStageIndexRef.current;
      const curStage = effectiveStages[curStageIdx] ?? effectiveStages[0];

      const msgId = `user-${Date.now()}`;
      const candidateMsg: ChatMessage = {
        id: msgId,
        role: 'candidate',
        content,
        timestamp: Date.now(),
        stageId: curStage.id,
        stageType: curStage.type,
        stageIndex: curStageIdx,
        stageTotal: effectiveStages.length,
        ...(languageAlert ? { languageAlert } : {}),
      };

      const nextHistory = [...baseHistory, candidateMsg];
      latestMessagesRef.current = nextHistory;
      onMessagesChange(() => nextHistory);

      if (
        (interviewConfig.nonNativeCoach?.enabled &&
          interviewConfig.nonNativeCoach.autoFeedback) ||
        languageAlert?.needsRescue
      ) {
        void runLanguageCoach(msgId, lastInterviewerQuestion, content);
      }

      await requestNextInterviewerTurn(nextHistory, curStageIdx);
    },
    [
      clearVoiceSync,
      commitPartialInterviewerMessage,
      effectiveStages,
      interviewConfig.language,
      interviewConfig.nonNativeCoach,
      isEvaluating,
      isStreaming,
      onMessagesChange,
      requestNextInterviewerTurn,
      runLanguageCoach,
      tts,
    ]
  );

  const stt = useSpeechRecognition({
    engine: voiceSettings.sttEngine,
    language: interviewConfig.language,
    autoSendOnSilence: voiceSettings.autoSendOnSilence || voiceSettings.handsFreeMode,
    silenceTimeoutMs: voiceSettings.silenceTimeoutMs,
    errorMessages: copy.voiceErrors,
    geminiSettings: {
      baseUrl: voiceSettings.geminiTtsBaseUrl,
      apiKey: voiceSettings.geminiTtsApiKey,
      model: voiceSettings.geminiSttModel || 'gemini-flash-latest',
      fallbackProviderApiKey: fallbackGeminiVoiceKey,
    },
    cloudSettings: {
      baseUrl: voiceSettings.cloudBaseUrl,
      apiKey: voiceSettings.cloudApiKey,
      model: voiceSettings.cloudSttModel,
      fallbackProviderApiKey: fallbackVoiceKey,
    },
    onFinalTranscript: handleFinalTranscript,
    onAutoSend: () => {
      void sendCandidateReply();
    },
  });

  useEffect(() => {
    handleTtsQueueCompleteRef.current = () => {
      if (
        !voiceSettings.handsFreeMode ||
        isEvaluating ||
        isStreaming ||
        stt.isListening ||
        stt.isTranscribing
      ) {
        return;
      }
      stt.clearError();
      void stt.startListening();
    };
  }, [isEvaluating, isStreaming, stt, voiceSettings.handsFreeMode]);

  const handleInterruptAndListen = useCallback(() => {
    tts.unlockAudio();
    tts.stop();
    clearVoiceSync();
    if (isStreaming) {
      abortRef.current?.abort();
      commitPartialInterviewerMessage();
      setIsStreaming(false);
      setStreamingContent('');
    }
    setChatError(null);
    stt.clearError();
    tts.clearError();
    void stt.startListening();
  }, [clearVoiceSync, commitPartialInterviewerMessage, isStreaming, stt, tts]);

  useVoiceActivityDetector({
    enabled: voiceSettings.bargeInEnabled,
    active: (tts.isSpeaking || isStreaming) && !stt.isListening && !isEvaluating,
    onSpeechDetected: handleInterruptAndListen,
  });

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && (tts.isSpeaking || isStreaming)) {
        tts.stop();
        clearVoiceSync();
        if (isStreaming) {
          abortRef.current?.abort();
          commitPartialInterviewerMessage();
          setIsStreaming(false);
          setStreamingContent('');
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [clearVoiceSync, commitPartialInterviewerMessage, isStreaming, tts]);

  const requestNextTurnRef = useRef(requestNextInterviewerTurn);

  useEffect(() => {
    requestNextTurnRef.current = requestNextInterviewerTurn;
  }, [requestNextInterviewerTurn]);

  useEffect(() => {
    if (latestMessagesRef.current.length === 0 && !hasAutoStartedRef.current) {
      hasAutoStartedRef.current = true;
      triggerJoiningTransition('join');
      void requestNextTurnRef.current([]);
    }
    return () => {
      if (latestMessagesRef.current.length === 0) {
        hasAutoStartedRef.current = false;
      }
      abortRef.current?.abort();
    };
  }, [triggerJoiningTransition]);

  useEffect(() => {
    const justStartedListening = !prevListeningRef.current && stt.isListening;
    prevListeningRef.current = stt.isListening;
    if (justStartedListening && voiceSettings.handsFreeMode && sfxEnabledRef.current) {
      playCallSound('mic-open');
    }
  }, [stt.isListening, voiceSettings.handsFreeMode]);

  useEffect(() => {
    const hasTypedDraft = inputText.trim().length > 0;
    const isAnsweringNow =
      (stt.isListening || hasTypedDraft) &&
      !isStreaming &&
      !tts.isSpeaking &&
      !tts.isSynthesizing &&
      !isEvaluating;

    if (!isAnsweringNow) return;

    const timer = window.setInterval(() => {
      setTurnAnswerSeconds((prev) => prev + 1);
    }, 1000);

    return () => window.clearInterval(timer);
  }, [
    inputText,
    isEvaluating,
    isStreaming,
    stt.isListening,
    tts.isSpeaking,
    tts.isSynthesizing,
  ]);

  const voiceSyncMsgId = voiceSyncState?.msgId;
  const voiceSyncReleased = voiceSyncState?.released ?? true;

  useEffect(() => {
    if (!voiceSyncMsgId || voiceSyncReleased) return;

    if (tts.error || chatError) {
      clearVoiceSync();
      return;
    }

    if (!isStreaming && !tts.isSpeaking && !tts.isSynthesizing) {
      clearVoiceSync();
      return;
    }

    if (!tts.isSpeaking) {
      return;
    }

    if (voiceSyncFailsafeRef.current !== null) {
      window.clearTimeout(voiceSyncFailsafeRef.current);
      voiceSyncFailsafeRef.current = null;
    }

    const interval = window.setInterval(() => {
      const targetText = voiceSyncTargetTextRef.current;
      if (!targetText) return;

      const isCjkHeavy =
        /[\u4E00-\u9FFF\u3040-\u30FF\uAC00-\uD7AF]/.test(targetText.slice(0, 40));
      const charsPerSec = (isCjkHeavy ? 7.5 : 18.5) * Math.max(0.75, voiceSettings.speechRate);
      voiceSyncFracRef.current += (charsPerSec * 50) / 1000;
      const step = Math.floor(voiceSyncFracRef.current);
      if (step < 1) return;
      voiceSyncFracRef.current -= step;

      setVoiceSyncState((prev) => {
        if (!prev || prev.msgId !== voiceSyncMsgId || prev.released) return prev;
        const nextVisible = Math.min(targetText.length, prev.visibleChars + step);
        if (nextVisible === prev.visibleChars) return prev;
        return { ...prev, visibleChars: nextVisible };
      });
    }, 50);

    return () => window.clearInterval(interval);
  }, [
    chatError,
    clearVoiceSync,
    isStreaming,
    tts.error,
    tts.isSpeaking,
    tts.isSynthesizing,
    voiceSettings.speechRate,
    voiceSyncMsgId,
    voiceSyncReleased,
  ]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streamingContent, hintText]);

  const handleToggleMic = () => {
    if (stt.isListening) {
      stt.stopListening();
    } else {
      handleInterruptAndListen();
    }
  };

  const handleLanguageSwitch = (nextLang: InterviewLanguage) => {
    tts.stop();
    if (stt.isListening) {
      stt.stopListening();
    }
    onInterviewLanguageChange(nextLang);
  };

  const handleFetchHint = async () => {
    if (loadingHint || messages.length === 0) return;
    setLoadingHint(true);
    setChatError(null);
    try {
      const res = await fetch('/api/interview/hint', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          providerConfig,
          interviewConfig,
          messages,
          activeStageIndex: safeStageIndex,
        }),
      });
      const data = (await res.json()) as { hint?: string; error?: string };
      if (!res.ok) {
        setChatError(data.error || copy.hintFailed);
        return;
      }
      setHintText(data.hint || null);
      if (data.hint) {
        onMessagesChange((prev) => {
          const lastInterviewerIdx = [...prev]
            .reverse()
            .findIndex((m) => m.role === 'interviewer');
          if (lastInterviewerIdx === -1) return prev;
          const targetIdx = prev.length - 1 - lastInterviewerIdx;
          return prev.map((m, idx) =>
            idx === targetIdx ? { ...m, hint: data.hint } : m
          );
        });
      }
    } catch (err) {
      setChatError(err instanceof Error ? err.message : copy.hintFailed);
    } finally {
      setLoadingHint(false);
    }
  };

  const handleTranslateMessage = async (msg: ChatMessage) => {
    if (msg.translation) {
      setHiddenTranslations((prev) => ({ ...prev, [msg.id]: !prev[msg.id] }));
      return;
    }

    setTranslatingIds((prev) => ({ ...prev, [msg.id]: true }));
    setChatError(null);
    try {
      const res = await fetch('/api/interview/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          providerConfig,
          text: msg.content,
          sourceLanguage: interviewConfig.language,
          targetLanguage: nativeLanguage,
        }),
      });
      const data = (await res.json()) as {
        result?: ChatMessage['translation'];
        error?: string;
      };
      if (!res.ok || !data.result) {
        throw new Error(data.error || copy.translateFailed);
      }
      onMessagesChange((prev) =>
        prev.map((m) => (m.id === msg.id ? { ...m, translation: data.result } : m))
      );
      setHiddenTranslations((prev) => ({ ...prev, [msg.id]: false }));
    } catch (err) {
      setChatError(err instanceof Error ? err.message : copy.translateFailed);
    } finally {
      setTranslatingIds((prev) => ({ ...prev, [msg.id]: false }));
    }
  };

  const handleExpressLookup = async () => {
    const trimmed = expressInput.trim();
    if (!trimmed || expressLoading) return;
    setExpressLoading(true);
    setExpressError(null);
    try {
      const lastQuestion =
        [...messages].reverse().find((m) => m.role === 'interviewer')?.content ?? '';

      const res = await fetch('/api/interview/express-helper', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          providerConfig,
          interviewConfig,
          roughIdea: trimmed,
          lastQuestion,
        }),
      });
      const data = (await res.json()) as {
        result?: ExpressHelperResult;
        error?: string;
      };
      if (!res.ok || !data.result) {
        throw new Error(data.error || copy.expressHelperFailed);
      }
      setExpressResult(data.result);
    } catch (err) {
      setExpressError(err instanceof Error ? err.message : copy.expressHelperFailed);
    } finally {
      setExpressLoading(false);
    }
  };

  const handleInsertPhrase = (expression: string) => {
    setInputText((prev) => {
      const sep = prev.trim().length > 0 ? ' ' : '';
      return `${prev}${sep}${expression}`;
    });
    textareaRef.current?.focus();
  };

  const adjustSpeechSpeed = (delta: number) => {
    const nextRate = Math.max(
      0.75,
      Math.min(1.5, Math.round((voiceSettings.speechRate + delta) * 100) / 100)
    );
    onVoiceSettingsChange({ ...voiceSettings, speechRate: nextRate });
  };

  const cycleSpeechSpeed = () => {
    const idx = QUICK_SPEEDS.findIndex(
      (spd) => Math.abs(spd - voiceSettings.speechRate) < 0.04
    );
    const nextRate = QUICK_SPEEDS[(idx + 1) % QUICK_SPEEDS.length];
    onVoiceSettingsChange({ ...voiceSettings, speechRate: nextRate });
  };

  const handleAdvanceStage = () => {
    if (safeStageIndex >= effectiveStages.length - 1 || isStreaming || isEvaluating) return;
    tts.unlockAudio();
    tts.stop();
    clearVoiceSync();
    stt.stopListening();
    if (isStreaming) {
      abortRef.current?.abort();
    }
    const baseHistory = commitPartialInterviewerMessage() ?? latestMessagesRef.current;
    setHintText(null);
    setChatError(null);
    setTurnAnswerSeconds(0);
    const nextIdx = safeStageIndex + 1;
    activeStageIndexRef.current = nextIdx;
    setActiveStageIndex(nextIdx);
    triggerJoiningTransition('stage');
    void requestNextInterviewerTurn(baseHistory, nextIdx);
  };

  const stageInterviewerCount = messages.filter(
    (m) => m.role === 'interviewer' && (m.stageIndex ?? 0) === safeStageIndex
  ).length;
  const stageCandidateCount = messages.filter(
    (m) => m.role === 'candidate' && (m.stageIndex ?? 0) === safeStageIndex
  ).length;
  const activeRound = Math.max(
    1,
    Math.min(activeStage.rounds, stageInterviewerCount || 1)
  );
  const stageTargetReached = stageCandidateCount >= activeStage.rounds;

  const statusLabel = isStreaming
    ? copy.statusStreaming
    : tts.isSynthesizing
      ? copy.statusSynthesizing
      : tts.isSpeaking
        ? copy.statusSpeaking
        : stt.isListening
          ? copy.statusListening
          : stt.isTranscribing
            ? copy.statusTranscribing
            : copy.statusIdle;

  const activePersona = getInterviewerPersona(activeStage.type);
  const avatarState: InterviewerAvatarState = isJoiningStage
    ? 'joining'
    : tts.isSpeaking
      ? 'speaking'
      : tts.isSynthesizing
        ? 'synthesizing'
        : isStreaming
          ? 'thinking'
          : stt.isListening
            ? 'listening'
            : 'idle';

  const latestInterviewerText =
    [...messages].reverse().find((m) => m.role === 'interviewer')?.content ?? '';
  const syncedTurnMessage =
    voiceSyncState && !voiceSyncState.released
      ? messages.find((m) => m.id === voiceSyncState.msgId)?.content ?? ''
      : '';
  const voiceSyncTargetText = syncedTurnMessage || streamingContent;
  voiceSyncTargetTextRef.current = voiceSyncTargetText;

  const isMaskingActiveTurn =
    Boolean(voiceSyncState && !voiceSyncState.released) &&
    (Boolean(streamingContent.trim()) ||
      messages[messages.length - 1]?.id === voiceSyncState?.msgId);

  const liveCaptionText = isMaskingActiveTurn
    ? voiceSyncTargetText.slice(0, voiceSyncState?.visibleChars ?? 0)
    : streamingContent.trim()
      ? streamingContent
      : latestInterviewerText;

  return (
    <div
      className={`mx-auto flex h-[calc(100vh-76px)] flex-col px-4 py-4 sm:px-6 ${
        showVideoStage ? 'max-w-7xl' : 'max-w-5xl'
      }`}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold text-slate-900 dark:text-white">
            {interviewConfig.targetRole}
          </span>
          {interviewConfig.company && (
            <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              {interviewConfig.company}
            </span>
          )}
          {effectiveStages.length > 1 && (
            <span className="rounded-lg bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
              {copy.stageProgress(
                safeStageIndex + 1,
                effectiveStages.length,
                i18n.setup.interviewTypeOptions[activeStage.type]
              )}
            </span>
          )}
          <span className="rounded-lg bg-brand-50 px-2.5 py-0.5 text-xs font-medium text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">
            {copy.roundProgress(activeRound, activeStage.rounds)}
          </span>
          <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
            {formatDuration(elapsedSeconds)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <label className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
            <Languages className="h-3.5 w-3.5 text-brand-500" />
            <select
              aria-label={copy.interviewLanguageLabel}
              value={interviewConfig.language}
              onChange={(e) => handleLanguageSwitch(e.target.value as InterviewLanguage)}
              className="cursor-pointer bg-transparent text-xs font-medium outline-none dark:bg-slate-800"
            >
              {INTERVIEW_LANGUAGE_OPTIONS.map((lang) => (
                <option key={lang} value={lang}>
                  {i18n.interviewLanguages[lang]}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            onClick={() => onToggleNonNativeCoach(!nonNativeEnabled)}
            title={copy.nonNativeToggleLabel}
            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              nonNativeEnabled
                ? 'border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{copy.nonNativeBadge}</span>
          </button>

          <button
            type="button"
            onClick={() => setExpressOpen((prev) => !prev)}
            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              expressOpen
                ? 'border-brand-400 bg-brand-50 text-brand-700 dark:border-brand-700 dark:bg-brand-950/60 dark:text-brand-300'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
            }`}
          >
            <span>{copy.expressHelperButton}</span>
          </button>

          <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => adjustSpeechSpeed(-0.1)}
              aria-label={copy.decreaseSpeed}
              title={copy.decreaseSpeed}
              className="px-2 py-1.5 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-700"
            >
              <Minus className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={cycleSpeechSpeed}
              className="px-1.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-700/60"
            >
              {copy.speedLabel}: {voiceSettings.speechRate.toFixed(2).replace(/0$/, '')}x
            </button>
            <button
              type="button"
              onClick={() => adjustSpeechSpeed(0.1)}
              aria-label={copy.increaseSpeed}
              title={copy.increaseSpeed}
              className="px-2 py-1.5 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-700"
            >
              <Plus className="h-3 w-3" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              const enabling = !voiceSettings.handsFreeMode;
              onVoiceSettingsChange({
                ...voiceSettings,
                handsFreeMode: enabling,
                ...(enabling ? { autoSpeak: true, autoSendOnSilence: true } : {}),
              });
            }}
            title={copy.handsFreeHint}
            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              voiceSettings.handsFreeMode
                ? 'border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400'
            }`}
          >
            <PhoneCall className="h-3.5 w-3.5" />
            <span>
              {voiceSettings.handsFreeMode ? copy.handsFreeOn : copy.handsFreeOff}
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              onVoiceSettingsChange({
                ...voiceSettings,
                bargeInEnabled: !voiceSettings.bargeInEnabled,
              })
            }
            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              voiceSettings.bargeInEnabled
                ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400'
            }`}
          >
            <Hand className="h-3.5 w-3.5" />
            <span>
              {voiceSettings.bargeInEnabled ? copy.bargeInOn : copy.bargeInOff}
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              onVoiceSettingsChange({
                ...voiceSettings,
                autoSpeak: !voiceSettings.autoSpeak,
              })
            }
            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              voiceSettings.autoSpeak
                ? 'border-brand-200 bg-brand-50 text-brand-700 dark:border-brand-800 dark:bg-brand-950/50 dark:text-brand-300'
                : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-400'
            }`}
          >
            {voiceSettings.autoSpeak ? (
              <Volume2 className="h-3.5 w-3.5" />
            ) : (
              <VolumeX className="h-3.5 w-3.5" />
            )}
            <span>{voiceSettings.autoSpeak ? copy.autoSpeakOn : copy.autoSpeakOff}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowVideoStage((prev) => !prev)}
            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              showVideoStage
                ? 'border-brand-300 bg-brand-50 text-brand-700 dark:border-brand-800 dark:bg-brand-950/60 dark:text-brand-300'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
            }`}
          >
            {showVideoStage ? (
              <Video className="h-3.5 w-3.5" />
            ) : (
              <VideoOff className="h-3.5 w-3.5" />
            )}
            <span>
              {showVideoStage ? copy.videoStage.toggleHide : copy.videoStage.toggleShow}
            </span>
          </button>

          <button
            type="button"
            onClick={handleFetchHint}
            disabled={loadingHint || isStreaming || messages.length === 0}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            {loadingHint ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Lightbulb className="h-3.5 w-3.5 text-amber-500" />
            )}
            <span>{copy.hintButton}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              tts.stop();
              stt.stopListening();
              onFinishInterview();
            }}
            disabled={isEvaluating || messages.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700 disabled:opacity-50"
          >
            {isEvaluating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Flag className="h-3.5 w-3.5" />
            )}
            <span>{isEvaluating ? copy.evaluatingButton : copy.finishButton}</span>
          </button>
        </div>
      </div>

      {/* Multi-Stage Loop Stepper */}
      {effectiveStages.length > 1 && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-200/80 bg-indigo-50/40 px-3.5 py-2 dark:border-indigo-900/60 dark:bg-indigo-950/20">
          <div className="flex flex-wrap items-center gap-1.5">
            {effectiveStages.map((stage, idx) => {
              const isDone = idx < safeStageIndex;
              const isCurrent = idx === safeStageIndex;
              return (
                <div
                  key={stage.id}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    isCurrent
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : isDone
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                        : 'bg-white/80 text-slate-500 dark:bg-slate-800/70 dark:text-slate-400'
                  }`}
                >
                  {isDone ? (
                    <CheckCircle2 className="h-3 w-3" />
                  ) : (
                    <span className="font-bold">{idx + 1}.</span>
                  )}
                  <span>{i18n.setup.interviewTypeOptions[stage.type]}</span>
                </div>
              );
            })}
          </div>

          {safeStageIndex < effectiveStages.length - 1 && (
            <div className="flex items-center gap-2">
              {stageTargetReached && (
                <span className="hidden text-[11px] font-medium text-emerald-700 dark:text-emerald-300 sm:inline">
                  {copy.stageCompleteNotice}
                </span>
              )}
              <button
                type="button"
                onClick={handleAdvanceStage}
                disabled={isStreaming || isEvaluating}
                className={`inline-flex items-center gap-1 rounded-lg px-3 py-1 text-xs font-semibold transition-colors disabled:opacity-50 ${
                  stageTargetReached
                    ? 'bg-emerald-600 text-white shadow-sm hover:bg-emerald-700'
                    : 'border border-indigo-300 bg-white text-indigo-700 hover:bg-indigo-50 dark:border-indigo-700 dark:bg-slate-900 dark:text-indigo-300'
                }`}
              >
                <span>{copy.nextStageButton.replace(/\s*→$/, '')}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Live status & Barge-In action strip */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-100/70 px-4 py-2 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-300">
        <div className="flex items-center gap-2.5">
          <div className="flex h-4 items-center gap-0.5">
            {[0, 1, 2, 3].map((bar) => (
              <span
                key={bar}
                style={{ animationDelay: `${bar * 140}ms` }}
                className={`w-1 rounded-full transition-all ${
                  tts.isSpeaking || stt.isListening || isStreaming
                    ? 'h-3.5 animate-wave bg-brand-500'
                    : 'h-1.5 bg-slate-400 dark:bg-slate-600'
                }`}
              />
            ))}
          </div>
          <span>{statusLabel}</span>
        </div>

        <div className="flex items-center gap-2">
          {(tts.isSpeaking || isStreaming) && (
            <>
              <button
                type="button"
                onClick={handleInterruptAndListen}
                disabled={!stt.isSupported}
                className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white shadow-sm transition-colors hover:bg-rose-700 disabled:opacity-50"
              >
                <Mic className="h-3 w-3" />
                <span>{copy.interruptAndSpeak}</span>
              </button>
              {tts.isSpeaking && (
                <button
                  type="button"
                  onClick={() => {
                    tts.stop();
                    clearVoiceSync();
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] font-medium text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                >
                  <Square className="h-2.5 w-2.5 fill-current" />
                  <span>{copy.stopSpeaking}</span>
                </button>
              )}
            </>
          )}

          <button
            type="button"
            onClick={onOpenSettings}
            className="text-brand-600 hover:underline dark:text-brand-400"
          >
            {i18n.settings.adjustModelVoice}
          </button>
        </div>
      </div>

      {/* Main Studio Body: Optional Video Call Stage + Transcript & Composer */}
      <div
        className={
          showVideoStage
            ? 'flex min-h-0 flex-1 flex-col gap-3 lg:grid lg:grid-cols-12 lg:gap-4'
            : 'flex min-h-0 flex-1 flex-col'
        }
      >
        {showVideoStage && (
          <div className="shrink-0 lg:col-span-5 lg:flex lg:min-h-0 lg:flex-col lg:overflow-y-auto lg:pr-0.5">
            <InterviewerVideoStage
              interviewType={activeStage.type}
              company={interviewConfig.company}
              targetRole={interviewConfig.targetRole}
              stageIndex={safeStageIndex}
              totalStages={effectiveStages.length}
              elapsedSeconds={elapsedSeconds}
              turnAnswerSeconds={turnAnswerSeconds}
              avatarState={avatarState}
              speechRate={voiceSettings.speechRate}
              liveCaptionText={liveCaptionText}
              isMicActive={stt.isListening}
              sfxEnabled={sfxEnabled}
              onToggleSfx={() => setSfxEnabled((prev) => !prev)}
              i18n={i18n}
            />
          </div>
        )}

        <div
          className={`flex min-h-0 flex-1 flex-col ${
            showVideoStage ? 'lg:col-span-7' : ''
          }`}
        >
      {/* Transcript viewport */}
      <div className="flex-1 space-y-4 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-5">
        {messages.map((msg, idx) => {
          const isInterviewer = msg.role === 'interviewer';
          const isThisSpeaking = tts.speakingMessageId === msg.id && tts.isSpeaking;
          const isTranslating = Boolean(translatingIds[msg.id]);
          const showTranslation = Boolean(msg.translation && !hiddenTranslations[msg.id]);
          const isCoaching = Boolean(coachingIds[msg.id]);
          const isCoachCollapsed = Boolean(collapsedCoachIds[msg.id]);

          const prevInterviewerQuestion =
            !isInterviewer
              ? [...messages.slice(0, idx)]
                  .reverse()
                  .find((m) => m.role === 'interviewer')?.content ?? ''
              : '';
          const prevStageIdx = idx > 0 ? messages[idx - 1]?.stageIndex : undefined;
          const msgPersona = getInterviewerPersona(msg.stageType ?? activeStage.type);
          const showStageBanner =
            effectiveStages.length > 1 &&
            msg.stageType &&
            (idx === 0 || msg.stageIndex !== prevStageIdx);

          return (
            <div key={msg.id} className="space-y-2">
              {showStageBanner && msg.stageType && (
                <div className="flex items-center gap-2 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-indigo-700 dark:text-indigo-300">
                  <span className="h-px flex-1 bg-indigo-200 dark:bg-indigo-900/60" />
                  <span>
                    {copy.stageDivider(
                      (msg.stageIndex ?? 0) + 1,
                      i18n.setup.interviewTypeOptions[msg.stageType]
                    )}
                  </span>
                  <span className="h-px flex-1 bg-indigo-200 dark:bg-indigo-900/60" />
                </div>
              )}
              <div
                className={`flex gap-3 ${isInterviewer ? 'justify-start' : 'justify-end'}`}
              >
                {isInterviewer && (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-600 text-white">
                    <Bot className="h-4 w-4" />
                  </div>
                )}

                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 sm:max-w-[78%] ${
                    isInterviewer
                      ? 'border border-slate-200 bg-slate-50 text-slate-900 dark:border-slate-800 dark:bg-slate-800/70 dark:text-slate-100'
                      : 'bg-brand-600 text-white'
                  }`}
                >
                  <div className="mb-1 flex flex-wrap items-center justify-between gap-3 text-[11px] opacity-80">
                    <span className="font-medium">
                      {isInterviewer
                        ? `${msgPersona.name} · ${copy.speakerInterviewer}`
                        : copy.speakerCandidate}
                    </span>

                    {isInterviewer && (
                      <div className="flex items-center gap-2">
                        {nonNativeEnabled && (
                          <button
                            type="button"
                            onClick={() => void handleTranslateMessage(msg)}
                            disabled={isTranslating}
                            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 hover:bg-slate-200/70 dark:hover:bg-slate-700"
                          >
                            {isTranslating ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Languages className="h-3 w-3" />
                            )}
                            <span>
                              {isTranslating
                                ? copy.translating
                                : showTranslation
                                  ? copy.hideTranslation
                                  : copy.translateButton}
                            </span>
                          </button>
                        )}

                        {tts.isSupported && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                isThisSpeaking
                                  ? tts.stop()
                                  : void tts.speak(msg.content, msg.id)
                              }
                              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 hover:bg-slate-200/70 dark:hover:bg-slate-700"
                            >
                              {isThisSpeaking ? (
                                <>
                                  <Square className="h-2.5 w-2.5 fill-current" />
                                  <span>{copy.stopAudioShort}</span>
                                </>
                              ) : (
                                <>
                                  <Volume2 className="h-3 w-3" />
                                  <span>{copy.replayAudio}</span>
                                </>
                              )}
                            </button>

                            {nonNativeEnabled && !isThisSpeaking && (
                              <button
                                type="button"
                                onClick={() =>
                                  void tts.speak(msg.content, `${msg.id}-slow`, {
                                    rateOverride: 0.8,
                                  })
                                }
                                className="rounded px-1.5 py-0.5 font-medium hover:bg-slate-200/70 dark:hover:bg-slate-700"
                              >
                                {copy.listenSlow}
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    )}
                  </div>

                  {isInterviewer &&
                  voiceSyncState &&
                  !voiceSyncState.released &&
                  voiceSyncState.msgId === msg.id ? (
                    <div className="space-y-2">
                      {voiceSyncState.visibleChars > 0 ? (
                        <FormattedMessageText
                          text={msg.content.slice(0, voiceSyncState.visibleChars)}
                        />
                      ) : (
                        <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-300">
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>{copy.statusSynthesizing}</span>
                        </div>
                      )}
                      {voiceSyncState.visibleChars < msg.content.length && (
                        <button
                          type="button"
                          onClick={clearVoiceSync}
                          className="text-[11px] font-medium text-brand-600 hover:underline dark:text-brand-400"
                        >
                          {copy.showTextNow}
                        </button>
                      )}
                    </div>
                  ) : (
                    <FormattedMessageText text={msg.content} />
                  )}

                  {isInterviewer && showTranslation && msg.translation && (
                    <div className="mt-2.5 border-t border-slate-200/80 pt-2 text-xs text-slate-700 dark:border-slate-700 dark:text-slate-200">
                      <div className="font-semibold text-brand-700 dark:text-brand-300">
                        {copy.translationLabel}
                      </div>
                      <p className="mt-1 leading-relaxed">{msg.translation.translation}</p>
                      {msg.translation.keyTerms.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          <span className="font-medium text-slate-500 dark:text-slate-400">
                            {copy.keyTermsLabel}:
                          </span>
                          {msg.translation.keyTerms.map((term, tIdx) => (
                            <span
                              key={tIdx}
                              className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] dark:border-slate-700 dark:bg-slate-900"
                            >
                              <strong>{term.term}</strong>: {term.meaning}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {!isInterviewer && (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                    <User className="h-4 w-4" />
                  </div>
                )}
              </div>

              {/* Candidate live rescue & non-native language coach panel */}
              {!isInterviewer &&
                (nonNativeEnabled ||
                  Boolean(msg.languageAlert?.needsRescue) ||
                  Boolean(msg.languageFeedback?.offTargetLanguage)) && (
                  <div className="mr-11 flex flex-col items-end space-y-1.5">
                    {msg.languageAlert && (
                      <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                        <span>
                          {msg.languageAlert.usedOffTargetLanguage
                            ? copy.offTargetLoggedBadge(msg.languageAlert.detectedLanguage)
                            : copy.confusedOrStuckBadge}
                        </span>
                      </div>
                    )}

                    {isCoaching && (
                      <div className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50/80 px-3 py-1.5 text-xs text-indigo-700 dark:border-indigo-900 dark:bg-indigo-950/40 dark:text-indigo-300">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>{copy.coachLoading}</span>
                      </div>
                    )}

                    {!isCoaching && !msg.languageFeedback && (
                      <button
                        type="button"
                        onClick={() =>
                          void runLanguageCoach(
                            msg.id,
                            prevInterviewerQuestion,
                            msg.content
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50/70 px-2.5 py-1 text-[11px] font-medium text-indigo-700 hover:bg-indigo-100 dark:border-indigo-900 dark:bg-indigo-950/40 dark:text-indigo-300"
                      >
                        <Sparkles className="h-3 w-3" />
                        <span>{copy.coachButton}</span>
                      </button>
                    )}

                    {msg.languageFeedback && (
                      <div
                        className={`w-full max-w-[85%] rounded-xl border p-3 text-xs text-slate-800 dark:text-slate-100 sm:max-w-[78%] ${
                          msg.languageAlert?.needsRescue ||
                          msg.languageFeedback.offTargetLanguage
                            ? 'border-amber-300 bg-amber-50/70 dark:border-amber-800/80 dark:bg-amber-950/25'
                            : 'border-indigo-200/90 bg-indigo-50/60 dark:border-indigo-900/70 dark:bg-indigo-950/30'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Sparkles
                              className={`h-3.5 w-3.5 ${
                                msg.languageAlert?.needsRescue ||
                                msg.languageFeedback.offTargetLanguage
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-indigo-600 dark:text-indigo-400'
                              }`}
                            />
                            <span className="font-semibold text-indigo-900 dark:text-indigo-200">
                              {msg.languageAlert?.needsRescue ||
                              msg.languageFeedback.offTargetLanguage
                                ? copy.rescueCardHeading
                                : copy.coachHeading}
                            </span>
                            <span className="rounded-full bg-indigo-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                              {copy.fluencyScore(msg.languageFeedback.fluencyScore)}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setCollapsedCoachIds((prev) => ({
                                ...prev,
                                [msg.id]: !prev[msg.id],
                              }))
                            }
                            className="rounded p-0.5 text-slate-500 hover:bg-indigo-100 dark:hover:bg-indigo-900"
                          >
                            {isCoachCollapsed ? (
                              <ChevronDown className="h-4 w-4" />
                            ) : (
                              <ChevronUp className="h-4 w-4" />
                            )}
                          </button>
                        </div>

                        {!isCoachCollapsed && (
                          <div className="mt-2.5 space-y-2.5">
                            {msg.languageFeedback.questionClarification && (
                              <div className="rounded-lg border border-amber-200/80 bg-white/90 p-2.5 dark:border-amber-900/60 dark:bg-slate-900/80">
                                <div className="font-semibold text-amber-700 dark:text-amber-300">
                                  {copy.questionClarificationLabel}
                                </div>
                                <p className="mt-1 leading-relaxed text-slate-700 dark:text-slate-200">
                                  {msg.languageFeedback.questionClarification}
                                </p>
                              </div>
                            )}

                            {msg.languageFeedback.nextStepGuide && (
                              <div className="rounded-lg border border-emerald-200/80 bg-white/90 p-2.5 dark:border-emerald-900/60 dark:bg-slate-900/80">
                                <div className="font-semibold text-emerald-700 dark:text-emerald-300">
                                  {copy.nextStepGuideLabel}
                                </div>
                                <p className="mt-1 leading-relaxed text-slate-700 dark:text-slate-200">
                                  {msg.languageFeedback.nextStepGuide}
                                </p>
                              </div>
                            )}

                            <div className="rounded-lg border border-indigo-200/80 bg-white p-2.5 dark:border-indigo-900/60 dark:bg-slate-900/80">
                              <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                                <span className="font-semibold text-indigo-700 dark:text-indigo-300">
                                  {copy.polishedLabel}
                                </span>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void tts.speak(
                                        msg.languageFeedback!.naturalRewrite,
                                        `coach-${msg.id}-1x`,
                                        { rateOverride: 1.0 }
                                      )
                                    }
                                    className="inline-flex items-center gap-1 rounded border border-slate-200 px-1.5 py-0.5 text-[11px] hover:bg-slate-50 dark:border-slate-700"
                                  >
                                    <Volume2 className="h-3 w-3" />
                                    <span>{copy.listenNormal}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void tts.speak(
                                        msg.languageFeedback!.naturalRewrite,
                                        `coach-${msg.id}-slow`,
                                        { rateOverride: 0.8 }
                                      )
                                    }
                                    className="inline-flex items-center gap-1 rounded border border-brand-200 bg-brand-50 px-1.5 py-0.5 text-[11px] text-brand-700 hover:bg-brand-100 dark:border-brand-800 dark:bg-brand-950/60 dark:text-brand-300"
                                  >
                                    <Volume2 className="h-3 w-3" />
                                    <span>{copy.listenSlow}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setInputText(msg.languageFeedback!.naturalRewrite);
                                      inputTextRef.current =
                                        msg.languageFeedback!.naturalRewrite;
                                      textareaRef.current?.focus();
                                    }}
                                    className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                                  >
                                    {copy.insertToRetry}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onSavePhrase({
                                        expression: msg.languageFeedback!.naturalRewrite,
                                        original: msg.content,
                                        meaning: msg.languageFeedback!.tip,
                                        language: interviewConfig.language,
                                        targetRole: interviewConfig.targetRole,
                                      })
                                    }
                                    disabled={isPhraseSaved(
                                      msg.languageFeedback.naturalRewrite
                                    )}
                                    className="inline-flex items-center gap-1 rounded border border-slate-200 px-1.5 py-0.5 text-[11px] hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700"
                                  >
                                    {isPhraseSaved(msg.languageFeedback.naturalRewrite) ? (
                                      <>
                                        <BookmarkCheck className="h-3 w-3 text-emerald-500" />
                                        <span>{copy.savedPhrase}</span>
                                      </>
                                    ) : (
                                      <>
                                        <Bookmark className="h-3 w-3" />
                                        <span>{copy.savePhrase}</span>
                                      </>
                                    )}
                                  </button>
                                </div>
                              </div>
                              <p className="leading-relaxed text-slate-900 dark:text-slate-100">
                                {msg.languageFeedback.naturalRewrite}
                              </p>
                            </div>

                            {msg.languageFeedback.recoveryPhrases &&
                              msg.languageFeedback.recoveryPhrases.length > 0 && (
                                <div className="space-y-1.5">
                                  <div className="font-semibold text-slate-700 dark:text-slate-200">
                                    {copy.recoveryPhrasesLabel}
                                  </div>
                                  {msg.languageFeedback.recoveryPhrases.map(
                                    (phrase, pIdx) => (
                                      <div
                                        key={pIdx}
                                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200/70 bg-white/80 px-2.5 py-1.5 dark:border-amber-900/50 dark:bg-slate-900/60"
                                      >
                                        <span className="text-slate-800 dark:text-slate-100">
                                          “{phrase}”
                                        </span>
                                        <div className="flex items-center gap-1">
                                          <button
                                            type="button"
                                            onClick={() =>
                                              void tts.speak(
                                                phrase,
                                                `rec-${msg.id}-${pIdx}`,
                                                { rateOverride: 0.9 }
                                              )
                                            }
                                            className="rounded border border-slate-200 px-1.5 py-0.5 text-[10px] hover:bg-slate-50 dark:border-slate-700"
                                          >
                                            {copy.listenNormal}
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setInputText(phrase);
                                              inputTextRef.current = phrase;
                                              textareaRef.current?.focus();
                                            }}
                                            className="rounded border border-brand-200 bg-brand-50 px-1.5 py-0.5 text-[10px] font-medium text-brand-700 hover:bg-brand-100 dark:border-brand-800 dark:bg-brand-950/60 dark:text-brand-300"
                                          >
                                            {copy.insertToRetry}
                                          </button>
                                        </div>
                                      </div>
                                    )
                                  )}
                                </div>
                              )}

                          {msg.languageFeedback.upgrades.length > 0 && (
                            <div className="space-y-1.5">
                              <div className="font-semibold text-slate-700 dark:text-slate-200">
                                {copy.upgradesLabel}
                              </div>
                              {msg.languageFeedback.upgrades.map((up, uIdx) => (
                                <div
                                  key={uIdx}
                                  className="flex flex-wrap items-start justify-between gap-2 rounded-lg border border-indigo-200/70 bg-white/80 px-2.5 py-1.5 dark:border-indigo-900/50 dark:bg-slate-900/60"
                                >
                                  <div className="space-y-0.5">
                                    <div>
                                      {up.original && (
                                        <span className="mr-1.5 text-slate-400 line-through">
                                          {up.original}
                                        </span>
                                      )}
                                      <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                                        → {up.improved}
                                      </span>
                                    </div>
                                    {up.explanation && (
                                      <div className="text-[11px] text-slate-600 dark:text-slate-300">
                                        {up.explanation}
                                      </div>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void tts.speak(
                                          up.improved,
                                          `up-${msg.id}-${uIdx}`,
                                          { rateOverride: 0.85 }
                                        )
                                      }
                                      className="rounded border border-slate-200 px-1.5 py-0.5 text-[10px] hover:bg-slate-50 dark:border-slate-700"
                                    >
                                      {copy.listenSlow}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onSavePhrase({
                                          expression: up.improved,
                                          original: up.original,
                                          meaning: up.explanation,
                                          language: interviewConfig.language,
                                          targetRole: interviewConfig.targetRole,
                                        })
                                      }
                                      disabled={isPhraseSaved(up.improved)}
                                      className="rounded border border-slate-200 px-1.5 py-0.5 text-[10px] hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700"
                                    >
                                      {isPhraseSaved(up.improved)
                                        ? copy.savedPhrase
                                        : copy.savePhrase}
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}

                          {msg.languageFeedback.tip && (
                            <p className="text-[11px] text-indigo-900 dark:text-indigo-200">
                              <strong>{copy.tipLabel}</strong> {msg.languageFeedback.tip}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {isStreaming && (
          <div className="flex justify-start gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-600 text-white">
              <Bot className="h-4 w-4" />
            </div>
            <div className="max-w-[85%] rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-slate-900 dark:border-slate-800 dark:bg-slate-800/70 dark:text-slate-100 sm:max-w-[78%]">
              <div className="mb-1 text-[11px] font-medium opacity-75">
                {`${activePersona.name} · ${copy.speakerInterviewer}`}
              </div>
              {voiceSyncState &&
              !voiceSyncState.released &&
              voiceSyncState.msgId === activeTurnMsgIdRef.current ? (
                <div className="space-y-2">
                  {voiceSyncState.visibleChars > 0 && streamingContent ? (
                    <FormattedMessageText
                      text={streamingContent.slice(0, voiceSyncState.visibleChars)}
                    />
                  ) : (
                    <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-300">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>
                        {tts.isSynthesizing
                          ? copy.statusSynthesizing
                          : copy.preparingQuestion}
                      </span>
                    </div>
                  )}
                  {streamingContent && (
                    <button
                      type="button"
                      onClick={clearVoiceSync}
                      className="text-[11px] font-medium text-brand-600 hover:underline dark:text-brand-400"
                    >
                      {copy.showTextNow}
                    </button>
                  )}
                </div>
              ) : streamingContent ? (
                <FormattedMessageText text={streamingContent} />
              ) : (
                <div className="flex items-center gap-2 text-sm text-slate-500">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>{copy.preparingQuestion}</span>
                </div>
              )}
            </div>
          </div>
        )}

        {hintText && (
          <div className="rounded-xl border border-amber-200 bg-amber-50/90 p-3.5 text-xs text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-100">
            <div className="mb-1.5 flex items-center justify-between font-semibold">
              <span className="flex items-center gap-1.5">
                <Lightbulb className="h-3.5 w-3.5 text-amber-500" />
                {copy.hintCardTitle}
              </span>
              <button
                type="button"
                onClick={() => setHintText(null)}
                className="rounded p-0.5 hover:bg-amber-200/50 dark:hover:bg-amber-900"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <FormattedMessageText text={hintText} compact />
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Live "How to Say..." Express Helper Drawer */}
      {expressOpen && (
        <div className="mt-2.5 rounded-2xl border border-brand-200 bg-brand-50/60 p-3.5 text-xs shadow-sm dark:border-brand-900 dark:bg-slate-900">
          <div className="mb-2 flex items-center justify-between gap-2">
            <div>
              <div className="font-semibold text-slate-900 dark:text-white">
                {copy.expressHelperTitle}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {copy.expressHelperSubtitle}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setExpressOpen(false)}
              className="rounded p-1 text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={expressInput}
              onChange={(e) => setExpressInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleExpressLookup();
                }
              }}
              placeholder={copy.expressHelperPlaceholder}
              className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
            <button
              type="button"
              onClick={() => void handleExpressLookup()}
              disabled={expressLoading || !expressInput.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-3.5 py-1.5 font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
            >
              {expressLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>
                {expressLoading ? copy.expressHelperLoading : copy.expressHelperSubmit}
              </span>
            </button>
          </div>

          {expressError && (
            <p className="mt-2 text-rose-600 dark:text-rose-400">{expressError}</p>
          )}

          {expressResult && (
            <div className="mt-3 space-y-2">
              {expressResult.suggestions.map((sug, sIdx) => (
                <div
                  key={sIdx}
                  className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-800/80"
                >
                  <div className="flex-1 space-y-0.5">
                    <span className="inline-block rounded bg-brand-100 px-1.5 py-0.5 text-[10px] font-semibold text-brand-700 dark:bg-brand-950 dark:text-brand-300">
                      {sug.style}
                    </span>
                    <p className="font-medium text-slate-900 dark:text-white">
                      {sug.expression}
                    </p>
                    {sug.note && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {sug.note}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        void tts.speak(sug.expression, `exp-${sIdx}-1x`, {
                          rateOverride: 1.0,
                        })
                      }
                      className="rounded border border-slate-200 px-2 py-1 text-[11px] hover:bg-slate-50 dark:border-slate-700"
                    >
                      {copy.listenNormal}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void tts.speak(sug.expression, `exp-${sIdx}-slow`, {
                          rateOverride: 0.8,
                        })
                      }
                      className="rounded border border-brand-200 bg-brand-50 px-2 py-1 text-[11px] text-brand-700 dark:border-brand-800 dark:bg-brand-950/60 dark:text-brand-300"
                    >
                      {copy.listenSlow}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleInsertPhrase(sug.expression)}
                      className="rounded bg-slate-900 px-2 py-1 text-[11px] font-medium text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900"
                    >
                      {copy.expressHelperInsert}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onSavePhrase({
                          expression: sug.expression,
                          meaning: sug.note,
                          language: interviewConfig.language,
                          targetRole: interviewConfig.targetRole,
                        })
                      }
                      disabled={isPhraseSaved(sug.expression)}
                      className="rounded border border-slate-200 px-2 py-1 text-[11px] disabled:opacity-60 dark:border-slate-700"
                    >
                      {isPhraseSaved(sug.expression) ? copy.savedPhrase : copy.savePhrase}
                    </button>
                  </div>
                </div>
              ))}

              {expressResult.keyVocabulary.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="font-semibold text-slate-600 dark:text-slate-300">
                    {copy.expressHelperVocab}:
                  </span>
                  {expressResult.keyVocabulary.map((vocab, vIdx) => (
                    <span
                      key={vIdx}
                      className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] dark:border-slate-700 dark:bg-slate-800"
                    >
                      <strong>{vocab.term}</strong> — {vocab.meaning}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {(chatError || stt.error || tts.error) && (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300">
          <span>{chatError || stt.error || tts.error}</span>
          <div className="flex items-center gap-2">
            {chatError && (
              <button
                type="button"
                onClick={() => void requestNextInterviewerTurn(messages)}
                className="rounded-lg bg-rose-600 px-2.5 py-1 font-medium text-white hover:bg-rose-700"
              >
                {copy.retry}
              </button>
            )}
            {stt.hasRetryableAudio && !stt.isTranscribing && (
              <button
                type="button"
                onClick={() => void stt.retryLastTranscription()}
                className="rounded-lg bg-amber-600 px-2.5 py-1 font-medium text-white hover:bg-amber-700"
              >
                {copy.retryTranscription}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setChatError(null);
                stt.clearError();
                tts.clearError();
              }}
              className="underline"
            >
              {copy.dismiss}
            </button>
          </div>
        </div>
      )}

      {stt.isListening && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50/80 px-3.5 py-1.5 text-xs text-rose-800 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-200">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 animate-pulse rounded-full bg-rose-600" />
            <span>
              {stt.interimTranscript
                ? `${copy.liveTranscriptPrefix}${stt.interimTranscript}`
                : copy.recordingBanner(stt.recordingSeconds)}
            </span>
          </div>
          <button
            type="button"
            onClick={stt.stopListening}
            className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-700"
          >
            <Square className="h-2.5 w-2.5 fill-current" />
            <span>{copy.stopAudioShort}</span>
          </button>
        </div>
      )}

      {stt.isTranscribing && (
        <div className="mt-2 flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50/80 px-3.5 py-1.5 text-xs text-indigo-800 dark:border-indigo-900/70 dark:bg-indigo-950/40 dark:text-indigo-200">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          <span>{copy.transcribingBanner(stt.transcribingSeconds)}</span>
        </div>
      )}

      <div className="mt-3 flex items-end gap-2.5 rounded-2xl border border-slate-200 bg-white p-2.5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <button
          type="button"
          onClick={handleToggleMic}
          disabled={(!stt.isSupported && !stt.isListening) || stt.isTranscribing || isEvaluating}
          title={
            stt.isSupported
              ? stt.isListening
                ? copy.micStopTitle
                : copy.micStartTitle
              : copy.micUnsupportedTitle
          }
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-all disabled:cursor-not-allowed disabled:opacity-40 ${
            stt.isListening
              ? 'animate-pulse bg-rose-600 text-white shadow-md shadow-rose-600/30 hover:bg-rose-700'
              : 'bg-slate-100 text-slate-700 hover:bg-brand-50 hover:text-brand-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-brand-950'
          }`}
        >
          {stt.isTranscribing ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : stt.isListening ? (
            <MicOff className="h-5 w-5" />
          ) : (
            <Mic className="h-5 w-5" />
          )}
        </button>

        <textarea
          ref={textareaRef}
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void sendCandidateReply();
            }
          }}
          placeholder={
            stt.isListening ? copy.composerListeningPlaceholder : copy.composerPlaceholder
          }
          rows={2}
          className="max-h-40 flex-1 resize-none bg-transparent py-2 text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:text-slate-100"
        />

        <button
          type="button"
          onClick={() => void sendCandidateReply()}
          disabled={!inputText.trim() || isEvaluating}
          className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-45"
        >
          <Send className="h-4 w-4" />
          <span className="hidden sm:inline">{copy.send}</span>
        </button>
      </div>
        </div>
      </div>
    </div>
  );
}
