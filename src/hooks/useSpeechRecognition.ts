'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  INTERVIEW_LANGUAGE_META,
  normalizeInterviewLanguage,
} from '@/lib/i18n';
import type { Messages } from '@/lib/i18n/types';
import type { InterviewLanguage, SttEngine } from '@/lib/types';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
}

interface BrowserSpeechRecognition extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => BrowserSpeechRecognition;

interface WindowWithSpeechRecognition extends Window {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
}

export interface UseSpeechRecognitionOptions {
  engine: SttEngine;
  language: InterviewLanguage;
  autoSendOnSilence: boolean;
  silenceTimeoutMs?: number;
  errorMessages: Messages['interview']['voiceErrors'];
  cloudSettings?: {
    baseUrl?: string;
    apiKey?: string;
    model?: string;
    fallbackProviderApiKey?: string;
  };
  onFinalTranscript: (text: string) => void;
  onAutoSend?: () => void;
}

export function useSpeechRecognition({
  engine,
  language,
  autoSendOnSilence,
  silenceTimeoutMs = 2500,
  errorMessages,
  cloudSettings,
  onFinalTranscript,
  onAutoSend,
}: UseSpeechRecognitionOptions) {
  const [isSupported, setIsSupported] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [error, setError] = useState<string | null>(null);

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const silenceTimerRef = useRef<number | null>(null);
  const hasFinalInTurnRef = useRef(false);

  const onFinalRef = useRef(onFinalTranscript);
  const onAutoSendRef = useRef(onAutoSend);
  const autoSendRef = useRef(autoSendOnSilence);
  const silenceTimeoutMsRef = useRef(Math.max(800, Math.min(8000, silenceTimeoutMs)));
  const cloudSettingsRef = useRef(cloudSettings);
  const errorMessagesRef = useRef(errorMessages);

  useEffect(() => {
    onFinalRef.current = onFinalTranscript;
  }, [onFinalTranscript]);

  useEffect(() => {
    onAutoSendRef.current = onAutoSend;
  }, [onAutoSend]);

  useEffect(() => {
    autoSendRef.current = autoSendOnSilence;
  }, [autoSendOnSilence]);

  useEffect(() => {
    silenceTimeoutMsRef.current = Math.max(800, Math.min(8000, silenceTimeoutMs));
  }, [silenceTimeoutMs]);

  useEffect(() => {
    cloudSettingsRef.current = cloudSettings;
  }, [cloudSettings]);

  useEffect(() => {
    errorMessagesRef.current = errorMessages;
  }, [errorMessages]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (engine === 'browser') {
      const win = window as WindowWithSpeechRecognition;
      setIsSupported(Boolean(win.SpeechRecognition || win.webkitSpeechRecognition));
    } else {
      const hasMedia =
        typeof navigator !== 'undefined' &&
        Boolean(navigator.mediaDevices?.getUserMedia) &&
        typeof MediaRecorder !== 'undefined';
      setIsSupported(hasMedia);
    }
  }, [engine]);

  const clearSilenceTimer = useCallback(() => {
    if (silenceTimerRef.current !== null) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
  }, []);

  const stopMediaTracks = useCallback(() => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
  }, []);

  const stopListening = useCallback(() => {
    clearSilenceTimer();

    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore already-stopped instances
      }
      recognitionRef.current = null;
    }

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        stopMediaTracks();
      }
    }

    setIsListening(false);
    setInterimTranscript('');
  }, [clearSilenceTimer, stopMediaTracks]);

  const startListening = useCallback(async () => {
    setError(null);
    setInterimTranscript('');
    hasFinalInTurnRef.current = false;

    const errs = errorMessagesRef.current;
    const normalizedLang = normalizeInterviewLanguage(language);
    const bcp47 = INTERVIEW_LANGUAGE_META[normalizedLang].bcp47;

    if (engine === 'browser') {
      const win = window as WindowWithSpeechRecognition;
      const RecognitionCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
      if (!RecognitionCtor) {
        setError(errs.sttUnsupported);
        return;
      }

      if (recognitionRef.current) {
        stopListening();
      }

      const recognition = new RecognitionCtor();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = bcp47;

      recognition.onresult = (event) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          const text = result[0]?.transcript ?? '';
          if (result.isFinal) {
            const trimmed = text.trim();
            if (trimmed) {
              hasFinalInTurnRef.current = true;
              onFinalRef.current(trimmed);
            }
          } else {
            interim += text;
          }
        }
        setInterimTranscript(interim);

        if (autoSendRef.current && (hasFinalInTurnRef.current || interim.trim())) {
          clearSilenceTimer();
          if (hasFinalInTurnRef.current && !interim.trim()) {
            silenceTimerRef.current = window.setTimeout(() => {
              stopListening();
              onAutoSendRef.current?.();
            }, silenceTimeoutMsRef.current);
          }
        }
      };

      recognition.onerror = (event) => {
        if (event.error === 'aborted' || event.error === 'no-speech') {
          return;
        }
        const latestErrs = errorMessagesRef.current;
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setError(latestErrs.micDenied);
        } else if (event.error === 'network') {
          setError(latestErrs.sttNetwork);
        } else {
          setError(latestErrs.sttGeneric(event.error));
        }
        setIsListening(false);
        setInterimTranscript('');
      };

      recognition.onend = () => {
        clearSilenceTimer();
        recognitionRef.current = null;
        setIsListening(false);
        setInterimTranscript('');
      };

      try {
        recognition.start();
        recognitionRef.current = recognition;
        setIsListening(true);
      } catch {
        setError(errs.sttStartFailed);
        setIsListening(false);
      }
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      audioChunksRef.current = [];

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';

      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        stopMediaTracks();
        mediaRecorderRef.current = null;
        setIsListening(false);

        const blob = new Blob(audioChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        audioChunksRef.current = [];
        if (blob.size < 256) return;

        setIsTranscribing(true);
        const latestErrs = errorMessagesRef.current;
        try {
          const form = new FormData();
          form.append('audio', blob, 'speech.webm');
          form.append('language', normalizedLang);
          if (cloudSettingsRef.current?.baseUrl) {
            form.append('cloudBaseUrl', cloudSettingsRef.current.baseUrl);
          }
          if (cloudSettingsRef.current?.apiKey) {
            form.append('cloudApiKey', cloudSettingsRef.current.apiKey);
          }
          if (cloudSettingsRef.current?.fallbackProviderApiKey) {
            form.append(
              'fallbackProviderApiKey',
              cloudSettingsRef.current.fallbackProviderApiKey
            );
          }
          if (cloudSettingsRef.current?.model) {
            form.append('model', cloudSettingsRef.current.model);
          }

          const res = await fetch('/api/voice/stt', {
            method: 'POST',
            body: form,
          });
          const data = (await res.json()) as { text?: string; error?: string };
          if (!res.ok) {
            setError(data.error || latestErrs.cloudSttFailed);
            return;
          }
          if (data.text) {
            onFinalRef.current(data.text);
            if (autoSendRef.current) {
              onAutoSendRef.current?.();
            }
          }
        } catch (err) {
          setError(err instanceof Error ? err.message : latestErrs.cloudSttUploadFailed);
        } finally {
          setIsTranscribing(false);
        }
      };

      recorder.start();
      mediaRecorderRef.current = recorder;
      setIsListening(true);
    } catch {
      stopMediaTracks();
      setError(errs.micAccessFailed);
      setIsListening(false);
    }
  }, [clearSilenceTimer, engine, language, stopListening, stopMediaTracks]);

  useEffect(() => {
    return () => {
      clearSilenceTimer();
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Ignore unmount cleanup error
        }
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // Ignore unmount cleanup error
        }
      }
      stopMediaTracks();
    };
  }, [clearSilenceTimer, stopMediaTracks]);

  return {
    isSupported,
    isListening,
    isTranscribing,
    interimTranscript,
    error,
    clearError: () => setError(null),
    startListening,
    stopListening,
  };
}
