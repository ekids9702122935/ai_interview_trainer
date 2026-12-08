'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  INTERVIEW_LANGUAGE_META,
  normalizeInterviewLanguage,
} from '@/lib/i18n';
import type { Messages } from '@/lib/i18n/types';
import { stripMarkdownForSpeech } from '@/lib/text-utils';
import type { InterviewLanguage, TtsEngine } from '@/lib/types';

export interface UseSpeechSynthesisOptions {
  engine: TtsEngine;
  language: InterviewLanguage;
  speechRate: number;
  browserVoiceName?: string;
  errorMessages: Messages['interview']['voiceErrors'];
  cloudSettings?: {
    baseUrl?: string;
    apiKey?: string;
    model?: string;
    voice?: string;
    fallbackProviderApiKey?: string;
  };
}

export interface SpeakOptions {
  rateOverride?: number;
  languageOverride?: InterviewLanguage;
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

  const lowerBcp = bcp47.toLowerCase();
  const baseLang = lowerBcp.split('-')[0];

  return (
    available.find((v) => v.lang.toLowerCase() === lowerBcp) ||
    available.find((v) => v.lang.toLowerCase().startsWith(baseLang))
  );
}

export function useSpeechSynthesis({
  engine,
  language,
  speechRate,
  browserVoiceName,
  errorMessages,
  cloudSettings,
}: UseSpeechSynthesisOptions) {
  const [isSupported, setIsSupported] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [error, setError] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const errorMessagesRef = useRef(errorMessages);

  useEffect(() => {
    errorMessagesRef.current = errorMessages;
  }, [errorMessages]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (engine === 'cloud') {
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

  const stop = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }

    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = '';
      audioRef.current = null;
    }

    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }

    setIsSpeaking(false);
    setSpeakingMessageId(null);
  }, []);

  const speak = useCallback(
    async (rawText: string, messageId?: string, options?: SpeakOptions) => {
      stop();
      setError(null);

      const cleaned = stripMarkdownForSpeech(rawText);
      if (!cleaned) return;

      const errs = errorMessagesRef.current;
      const targetLang = normalizeInterviewLanguage(options?.languageOverride ?? language);
      const bcp47 = INTERVIEW_LANGUAGE_META[targetLang].bcp47;
      const effectiveRate = Math.max(
        0.5,
        Math.min(2, options?.rateOverride ?? speechRate)
      );

      if (engine === 'browser') {
        if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
          setError(errs.ttsUnsupported);
          return;
        }

        const utterance = new SpeechSynthesisUtterance(cleaned);
        utterance.rate = effectiveRate;
        utterance.lang = bcp47;

        const available = window.speechSynthesis.getVoices();
        const chosen = pickMatchingVoice(
          available,
          bcp47,
          options?.languageOverride && options.languageOverride !== language
            ? undefined
            : browserVoiceName
        );
        if (chosen) {
          utterance.voice = chosen;
        }

        utterance.onstart = () => {
          setIsSpeaking(true);
          setSpeakingMessageId(messageId ?? null);
        };
        utterance.onend = () => {
          setIsSpeaking(false);
          setSpeakingMessageId(null);
        };
        utterance.onerror = (event) => {
          if (event.error !== 'canceled' && event.error !== 'interrupted') {
            setError(errorMessagesRef.current.ttsError(event.error));
          }
          setIsSpeaking(false);
          setSpeakingMessageId(null);
        };

        setIsSpeaking(true);
        setSpeakingMessageId(messageId ?? null);
        window.speechSynthesis.speak(utterance);
        return;
      }

      const controller = new AbortController();
      abortControllerRef.current = controller;
      setIsSpeaking(true);
      setSpeakingMessageId(messageId ?? null);

      try {
        const res = await fetch('/api/voice/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: cleaned.slice(0, 4000),
            voice: cloudSettings?.voice || 'alloy',
            model: cloudSettings?.model || 'gpt-4o-mini-tts',
            speed: effectiveRate,
            cloudBaseUrl: cloudSettings?.baseUrl,
            cloudApiKey: cloudSettings?.apiKey,
            fallbackProviderApiKey: cloudSettings?.fallbackProviderApiKey,
          }),
          signal: controller.signal,
        });

        if (!res.ok) {
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(
            data.error || `${errorMessagesRef.current.cloudTtsFailed} (${res.status})`
          );
        }

        const blob = await res.blob();
        if (controller.signal.aborted) return;

        const url = URL.createObjectURL(blob);
        objectUrlRef.current = url;
        const audio = new Audio(url);
        audioRef.current = audio;

        audio.onended = () => {
          stop();
        };
        audio.onerror = () => {
          setError(errorMessagesRef.current.audioPlayFailed);
          stop();
        };

        await audio.play();
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setError(err instanceof Error ? err.message : errorMessagesRef.current.cloudTtsFailed);
        setIsSpeaking(false);
        setSpeakingMessageId(null);
      }
    },
    [browserVoiceName, cloudSettings, engine, language, speechRate, stop]
  );

  useEffect(() => {
    return () => {
      stop();
    };
  }, [stop]);

  return {
    isSupported,
    isSpeaking,
    speakingMessageId,
    voices,
    error,
    clearError: () => setError(null),
    speak,
    stop,
  };
}
