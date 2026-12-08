'use client';

import { useEffect, useRef, useState } from 'react';

export interface UseVoiceActivityDetectorOptions {
  enabled: boolean;
  active: boolean;
  threshold?: number;
  sustainMs?: number;
  onSpeechDetected: () => void;
}

export function useVoiceActivityDetector({
  enabled,
  active,
  threshold = 0.065,
  sustainMs = 220,
  onSpeechDetected,
}: UseVoiceActivityDetectorOptions) {
  const [isMonitoring, setIsMonitoring] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const onSpeechRef = useRef(onSpeechDetected);

  useEffect(() => {
    onSpeechRef.current = onSpeechDetected;
  }, [onSpeechDetected]);

  useEffect(() => {
    if (!enabled || !active || typeof window === 'undefined') {
      setIsMonitoring(false);
      return;
    }

    const hasMedia =
      typeof navigator !== 'undefined' &&
      Boolean(navigator.mediaDevices?.getUserMedia) &&
      typeof AudioContext !== 'undefined';

    if (!hasMedia) {
      return;
    }

    let cancelled = false;
    let rafId: number | null = null;
    let stream: MediaStream | null = null;
    let audioContext: AudioContext | null = null;
    let sourceNode: MediaStreamAudioSourceNode | null = null;

    const cleanup = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (sourceNode) {
        try {
          sourceNode.disconnect();
        } catch {
          // Ignore disconnect errors during teardown
        }
        sourceNode = null;
      }
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
        stream = null;
      }
      if (audioContext) {
        void audioContext.close().catch(() => {});
        audioContext = null;
      }
      setIsMonitoring(false);
    };

    const startMonitor = async () => {
      try {
        setError(null);
        const captured = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });

        if (cancelled) {
          captured.getTracks().forEach((track) => track.stop());
          return;
        }

        stream = captured;
        audioContext = new AudioContext();
        sourceNode = audioContext.createMediaStreamSource(captured);
        const analyser = audioContext.createAnalyser();
        analyser.fftSize = 1024;
        sourceNode.connect(analyser);

        const data = new Float32Array(analyser.fftSize);
        let speechStartTime: number | null = null;
        setIsMonitoring(true);

        const checkAudio = () => {
          if (cancelled) return;
          analyser.getFloatTimeDomainData(data);

          let sumSquares = 0;
          for (let i = 0; i < data.length; i += 1) {
            sumSquares += data[i] * data[i];
          }
          const rms = Math.sqrt(sumSquares / data.length);
          const now = performance.now();

          if (rms >= threshold) {
            if (speechStartTime === null) {
              speechStartTime = now;
            } else if (now - speechStartTime >= sustainMs) {
              // Tear down VAD microphone stream BEFORE opening SpeechRecognition
              cancelled = true;
              cleanup();
              onSpeechRef.current();
              return;
            }
          } else {
            speechStartTime = null;
          }

          rafId = window.requestAnimationFrame(checkAudio);
        };

        rafId = window.requestAnimationFrame(checkAudio);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : null);
          cleanup();
        }
      }
    };

    void startMonitor();

    return () => {
      cancelled = true;
      cleanup();
    };
  }, [active, enabled, sustainMs, threshold]);

  return {
    isMonitoring,
    error,
  };
}
