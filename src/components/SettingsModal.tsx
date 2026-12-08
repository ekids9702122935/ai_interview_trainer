'use client';

import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Globe,
  Loader2,
  Mic,
  ShieldCheck,
  Trash2,
  Volume2,
  X,
  XCircle,
} from 'lucide-react';
import type { Messages } from '@/lib/i18n/types';
import {
  GEMINI_STT_MODELS,
  GEMINI_TTS_MODELS,
  GEMINI_TTS_VOICES,
  OPENAI_COMPATIBLE_PRESETS,
  PROVIDER_DEFINITIONS,
  SILENCE_TIMEOUT_OPTIONS,
} from '@/lib/llm/presets';
import type {
  LlmProviderId,
  ProviderConfig,
  ServerProviderStatus,
  SttEngine,
  TtsEngine,
  VoiceSettings,
} from '@/lib/types';
import { scoreVoiceNaturalness } from '@/hooks/useSpeechSynthesis';
import { isRawPcmMimeType, wrapPcmAsWav } from '@/lib/voice/audio-utils';

interface SettingsModalProps {
  isOpen: boolean;
  providerConfig: ProviderConfig;
  voiceSettings: VoiceSettings;
  serverStatus: ServerProviderStatus;
  availableBrowserVoices: SpeechSynthesisVoice[];
  messages: Messages;
  onClose: () => void;
  onSave: (provider: ProviderConfig, voice: VoiceSettings) => void;
}

export function SettingsModal({
  isOpen,
  providerConfig,
  voiceSettings,
  serverStatus,
  availableBrowserVoices,
  messages,
  onClose,
  onSave,
}: SettingsModalProps) {
  const [activeTab, setActiveTab] = useState<'llm' | 'voice'>('llm');
  const [draftProvider, setDraftProvider] = useState<ProviderConfig>(providerConfig);
  const [draftVoice, setDraftVoice] = useState<VoiceSettings>(voiceSettings);
  const [showKey, setShowKey] = useState(false);
  const [showVoiceKey, setShowVoiceKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [testingVoice, setTestingVoice] = useState(false);
  const [voiceTestResult, setVoiceTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const copy = messages.settings;

  useEffect(() => {
    if (isOpen) {
      setDraftProvider(providerConfig);
      setDraftVoice(voiceSettings);
      setTestResult(null);
      setVoiceTestResult(null);
    }
  }, [isOpen, providerConfig, voiceSettings]);

  if (!isOpen) return null;

  const providerDef = PROVIDER_DEFINITIONS[draftProvider.provider];
  const hasServerEnv = serverStatus[draftProvider.provider];

  const handleSelectProvider = (provider: LlmProviderId) => {
    const def = PROVIDER_DEFINITIONS[provider];
    setTestResult(null);
    if (provider === 'openai-compatible') {
      const preset = OPENAI_COMPATIBLE_PRESETS[0];
      setDraftProvider((prev) => ({
        ...prev,
        provider,
        presetId: preset.id,
        baseUrl: preset.baseUrl,
        model: preset.models[0],
      }));
      return;
    }

    setDraftProvider((prev) => ({
      ...prev,
      provider,
      baseUrl: def.defaultBaseUrl,
      model: def.defaultModel,
    }));
  };

  const handleSelectPreset = (presetId: string) => {
    const preset = OPENAI_COMPATIBLE_PRESETS.find((item) => item.id === presetId);
    if (!preset) return;
    setTestResult(null);
    setDraftProvider((prev) => ({
      ...prev,
      presetId: preset.id,
      baseUrl: preset.baseUrl || prev.baseUrl || '',
      model: preset.models[0] || prev.model || '',
    }));
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch('/api/test-connection', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ providerConfig: draftProvider }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        latencyMs?: number;
        replyPreview?: string;
        error?: string;
      };
      if (res.ok && data.ok) {
        setTestResult({
          ok: true,
          message: copy.connectionSuccess(data.latencyMs ?? 0, data.replyPreview || 'OK'),
        });
      } else {
        setTestResult({
          ok: false,
          message: data.error || copy.connectionFailed,
        });
      }
    } catch (err) {
      setTestResult({
        ok: false,
        message: err instanceof Error ? err.message : copy.networkError,
      });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = () => {
    onSave(draftProvider, draftVoice);
    onClose();
  };

  const handleTestVoiceSpeed = async () => {
    if (testingVoice) return;
    setTestingVoice(true);
    setVoiceTestResult(null);

    const sampleText = "Hi! Thanks for joining today's interview. Let's get started.";
    const engineLabel =
      draftVoice.ttsEngine === 'gemini'
        ? draftVoice.geminiTtsModel || 'gemini-2.5-flash-preview-tts'
        : draftVoice.ttsEngine === 'cloud'
          ? draftVoice.cloudTtsModel || 'gpt-4o-mini-tts'
          : 'Browser Neural';

    const startedAt = performance.now();

    try {
      if (draftVoice.ttsEngine === 'browser') {
        if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
          throw new Error(copy.testVoiceFailed);
        }
        window.speechSynthesis.cancel();
        const voices = window.speechSynthesis.getVoices();
        const chosen = draftVoice.browserVoiceName
          ? voices.find((v) => v.name === draftVoice.browserVoiceName)
          : [...voices].sort(
              (a, b) => scoreVoiceNaturalness(b, 'en-US') - scoreVoiceNaturalness(a, 'en-US')
            )[0];

        await new Promise<void>((resolve, reject) => {
          const utterance = new SpeechSynthesisUtterance(sampleText);
          utterance.lang = chosen?.lang || 'en-US';
          if (chosen) utterance.voice = chosen;
          utterance.rate = draftVoice.speechRate || 1.0;

          let settled = false;
          const fallbackTimer = window.setTimeout(() => {
            if (!settled) {
              settled = true;
              resolve();
            }
          }, 2500);

          utterance.onstart = () => {
            if (!settled) {
              settled = true;
              window.clearTimeout(fallbackTimer);
              resolve();
            }
          };
          utterance.onerror = (ev) => {
            if (!settled && ev.error !== 'canceled' && ev.error !== 'interrupted') {
              settled = true;
              window.clearTimeout(fallbackTimer);
              reject(new Error(copy.testVoiceFailed));
            }
          };
          window.speechSynthesis.speak(utterance);
        });

        const elapsedMs = Math.max(10, Math.round(performance.now() - startedAt));
        setVoiceTestResult({
          ok: true,
          message: copy.testVoiceResult(elapsedMs, chosen?.name || engineLabel),
        });
        return;
      }

      const payload =
        draftVoice.ttsEngine === 'gemini'
          ? {
              engine: 'gemini' as const,
              stream: true,
              text: sampleText,
              voice: draftVoice.geminiVoice || 'Kore',
              model: draftVoice.geminiTtsModel || 'gemini-2.5-flash-preview-tts',
              geminiBaseUrl: draftVoice.geminiTtsBaseUrl,
              geminiApiKey: draftVoice.geminiTtsApiKey,
              fallbackProviderApiKey:
                draftProvider.provider === 'gemini' ? draftProvider.apiKey : undefined,
            }
          : {
              engine: 'cloud' as const,
              text: sampleText,
              voice: draftVoice.cloudVoice || 'alloy',
              model: draftVoice.cloudTtsModel || 'gpt-4o-mini-tts',
              speed: draftVoice.speechRate || 1.0,
              cloudBaseUrl: draftVoice.cloudBaseUrl,
              cloudApiKey: draftVoice.cloudApiKey,
              fallbackProviderApiKey:
                draftProvider.provider === 'openai' ? draftProvider.apiKey : undefined,
            };

      const res = await fetch('/api/voice/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errData.error || copy.testVoiceFailed);
      }

      const contentType = res.headers.get('content-type') || '';
      let firstByteElapsedMs: number | null = null;
      let audioBlob: Blob;

      if (res.body) {
        const reader = res.body.getReader();
        const chunks: Uint8Array[] = [];
        let totalLen = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value && value.byteLength > 0) {
            if (firstByteElapsedMs === null) {
              firstByteElapsedMs = Math.round(performance.now() - startedAt);
            }
            chunks.push(value);
            totalLen += value.byteLength;
          }
        }
        const merged = new Uint8Array(totalLen);
        let offset = 0;
        for (const chunk of chunks) {
          merged.set(chunk, offset);
          offset += chunk.byteLength;
        }
        if (isRawPcmMimeType(contentType)) {
          const wav = wrapPcmAsWav(merged, contentType);
          const wavCopy = new Uint8Array(wav.byteLength);
          wavCopy.set(wav);
          audioBlob = new Blob([wavCopy.buffer], { type: 'audio/wav' });
        } else {
          audioBlob = new Blob([merged.buffer], { type: contentType || 'audio/mpeg' });
        }
      } else {
        audioBlob = await res.blob();
        firstByteElapsedMs = Math.round(performance.now() - startedAt);
      }

      const measuredMs = firstByteElapsedMs ?? Math.round(performance.now() - startedAt);
      const url = URL.createObjectURL(audioBlob);
      const audio = new Audio(url);
      audio.playbackRate = draftVoice.speechRate || 1.0;
      audio.onended = () => URL.revokeObjectURL(url);
      audio.onerror = () => URL.revokeObjectURL(url);
      void audio.play().catch(() => URL.revokeObjectURL(url));

      setVoiceTestResult({
        ok: true,
        message: copy.testVoiceResult(measuredMs, engineLabel),
      });
    } catch (err) {
      setVoiceTestResult({
        ok: false,
        message: err instanceof Error ? err.message : copy.testVoiceFailed,
      });
    } finally {
      setTestingVoice(false);
    }
  };

  const activePreset =
    draftProvider.provider === 'openai-compatible'
      ? OPENAI_COMPATIBLE_PRESETS.find((item) => item.id === draftProvider.presetId)
      : undefined;
  const modelSuggestions =
    draftProvider.provider === 'openai-compatible'
      ? activePreset?.models ?? []
      : providerDef.models;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              {copy.title}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {copy.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={copy.closeAria}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex gap-2 border-b border-slate-200 px-6 pt-3 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setActiveTab('llm')}
            className={`flex items-center gap-1.5 border-b-2 pb-2.5 text-sm font-medium transition-colors ${
              activeTab === 'llm'
                ? 'border-brand-600 text-brand-600 dark:border-brand-400 dark:text-brand-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <Globe className="h-4 w-4" />
            <span>{copy.tabLlm}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('voice')}
            className={`flex items-center gap-1.5 border-b-2 pb-2.5 text-sm font-medium transition-colors ${
              activeTab === 'voice'
                ? 'border-brand-600 text-brand-600 dark:border-brand-400 dark:text-brand-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <Mic className="h-4 w-4" />
            <span>{copy.tabVoice}</span>
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {activeTab === 'llm' ? (
            <>
              <div>
                <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  {copy.chooseProvider}
                </label>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {(Object.keys(PROVIDER_DEFINITIONS) as LlmProviderId[]).map((id) => {
                    const def = PROVIDER_DEFINITIONS[id];
                    const selected = draftProvider.provider === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => handleSelectProvider(id)}
                        className={`flex flex-col rounded-xl border p-3 text-left transition-all ${
                          selected
                            ? 'border-brand-500 bg-brand-50/70 ring-1 ring-brand-500 dark:border-brand-500 dark:bg-brand-950/30'
                            : 'border-slate-200 hover:border-slate-300 dark:border-slate-700 dark:hover:border-slate-600'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-slate-900 dark:text-white">
                            {def.label}
                          </span>
                          {serverStatus[id] && (
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                              {copy.envConfiguredBadge}
                            </span>
                          )}
                        </div>
                        <span className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          {copy.providerDescriptions[id]}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {draftProvider.provider === 'openai-compatible' && (
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                    {copy.compatiblePresetLabel}
                  </label>
                  <select
                    value={draftProvider.presetId || 'deepseek'}
                    onChange={(e) => handleSelectPreset(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    {OPENAI_COMPATIBLE_PRESETS.map((preset) => (
                      <option key={preset.id} value={preset.id}>
                        {preset.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                  {copy.baseUrlLabel}
                </label>
                <input
                  type="url"
                  value={draftProvider.baseUrl || ''}
                  onChange={(e) =>
                    setDraftProvider((prev) => ({ ...prev, baseUrl: e.target.value }))
                  }
                  placeholder={providerDef.defaultBaseUrl}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {copy.baseUrlHint}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                    {copy.modelIdLabel}
                  </label>
                  <input
                    type="text"
                    value={draftProvider.model}
                    onChange={(e) =>
                      setDraftProvider((prev) => ({ ...prev, model: e.target.value }))
                    }
                    placeholder={providerDef.defaultModel}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                  {modelSuggestions.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {modelSuggestions.map((modelName) => (
                        <button
                          key={modelName}
                          type="button"
                          onClick={() =>
                            setDraftProvider((prev) => ({ ...prev, model: modelName }))
                          }
                          className={`rounded-lg px-2 py-0.5 text-xs transition-colors ${
                            draftProvider.model === modelName
                              ? 'bg-brand-600 text-white'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                          }`}
                        >
                          {modelName}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="text-sm font-medium text-slate-700 dark:text-slate-200">
                      {copy.apiKeyLabel}
                    </label>
                    {draftProvider.apiKey && (
                      <button
                        type="button"
                        onClick={() =>
                          setDraftProvider((prev) => ({ ...prev, apiKey: '' }))
                        }
                        className="flex items-center gap-1 text-xs text-rose-600 hover:text-rose-700 dark:text-rose-400"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>{copy.clearKey}</span>
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <input
                      type={showKey ? 'text' : 'password'}
                      value={draftProvider.apiKey || ''}
                      onChange={(e) =>
                        setDraftProvider((prev) => ({ ...prev, apiKey: e.target.value }))
                      }
                      placeholder={
                        hasServerEnv
                          ? copy.apiKeyEnvPlaceholder
                          : activePreset?.keyPlaceholder || providerDef.keyPlaceholder
                      }
                      className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-3 pr-9 text-sm text-slate-900 outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={() => setShowKey((v) => !v)}
                      aria-label={showKey ? copy.hideKeyAria : copy.showKeyAria}
                      className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    >
                      {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  <p className="mt-1 flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                    <span>{copy.keyPrivacyNote}</span>
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/50">
                <button
                  type="button"
                  onClick={handleTestConnection}
                  disabled={testing}
                  className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-60 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100"
                >
                  {testing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{testing ? copy.testingConnection : copy.testConnection}</span>
                </button>

                {testResult && (
                  <div
                    className={`flex items-center gap-1.5 text-xs ${
                      testResult.ok
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {testResult.ok ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                    ) : (
                      <XCircle className="h-4 w-4 shrink-0" />
                    )}
                    <span className="max-w-sm break-all">{testResult.message}</span>
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="flex cursor-pointer items-start justify-between gap-3 rounded-xl border border-slate-200 p-3.5 dark:border-slate-700">
                  <div>
                    <div className="text-sm font-medium text-slate-900 dark:text-white">
                      {copy.autoSpeakTitle}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {copy.autoSpeakDesc}
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={draftVoice.autoSpeak}
                    onChange={(e) =>
                      setDraftVoice((prev) => ({ ...prev, autoSpeak: e.target.checked }))
                    }
                    className="mt-1 h-4 w-4 accent-brand-600"
                  />
                </label>

                <label className="flex cursor-pointer items-start justify-between gap-3 rounded-xl border border-slate-200 p-3.5 dark:border-slate-700">
                  <div>
                    <div className="text-sm font-medium text-slate-900 dark:text-white">
                      {copy.autoSendTitle}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {copy.autoSendDesc}
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={draftVoice.autoSendOnSilence}
                    onChange={(e) =>
                      setDraftVoice((prev) => ({
                        ...prev,
                        autoSendOnSilence: e.target.checked,
                      }))
                    }
                    className="mt-1 h-4 w-4 accent-brand-600"
                  />
                </label>

                <label className="flex cursor-pointer items-start justify-between gap-3 rounded-xl border border-slate-200 p-3.5 dark:border-slate-700">
                  <div>
                    <div className="text-sm font-medium text-slate-900 dark:text-white">
                      {copy.handsFreeTitle}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {copy.handsFreeDesc}
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={draftVoice.handsFreeMode}
                    onChange={(e) =>
                      setDraftVoice((prev) => ({
                        ...prev,
                        handsFreeMode: e.target.checked,
                        ...(e.target.checked
                          ? { autoSpeak: true, autoSendOnSilence: true }
                          : {}),
                      }))
                    }
                    className="mt-1 h-4 w-4 accent-brand-600"
                  />
                </label>

                <label className="flex cursor-pointer items-start justify-between gap-3 rounded-xl border border-slate-200 p-3.5 dark:border-slate-700">
                  <div>
                    <div className="text-sm font-medium text-slate-900 dark:text-white">
                      {copy.bargeInTitle}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {copy.bargeInDesc}
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={draftVoice.bargeInEnabled}
                    onChange={(e) =>
                      setDraftVoice((prev) => ({
                        ...prev,
                        bargeInEnabled: e.target.checked,
                      }))
                    }
                    className="mt-1 h-4 w-4 accent-brand-600"
                  />
                </label>
              </div>

              {(draftVoice.autoSendOnSilence || draftVoice.handsFreeMode) && (
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                    {copy.silenceTimeoutLabel}
                  </label>
                  <select
                    value={draftVoice.silenceTimeoutMs ?? 2500}
                    onChange={(e) =>
                      setDraftVoice((prev) => ({
                        ...prev,
                        silenceTimeoutMs: Number(e.target.value),
                      }))
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 sm:max-w-xs"
                  >
                    {SILENCE_TIMEOUT_OPTIONS.map((ms) => (
                      <option key={ms} value={ms}>
                        {(ms / 1000).toFixed(1)}s
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                    {copy.sttEngineLabel}
                  </label>
                  <select
                    value={draftVoice.sttEngine}
                    onChange={(e) =>
                      setDraftVoice((prev) => ({
                        ...prev,
                        sttEngine: e.target.value as SttEngine,
                      }))
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    <option value="browser">{copy.sttBrowserOption}</option>
                    <option value="gemini">{copy.sttGeminiOption}</option>
                    <option value="cloud">{copy.sttCloudOption}</option>
                  </select>
                  {draftVoice.sttEngine === 'browser' && (
                    <p className="mt-1 text-[11px] leading-relaxed text-amber-600 dark:text-amber-400">
                      {copy.browserSttMonolingualHint}
                    </p>
                  )}
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                    {copy.ttsEngineLabel}
                  </label>
                  <select
                    value={draftVoice.ttsEngine}
                    onChange={(e) =>
                      setDraftVoice((prev) => ({
                        ...prev,
                        ttsEngine: e.target.value as TtsEngine,
                      }))
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    <option value="browser">{copy.ttsBrowserOption}</option>
                    <option value="gemini">{copy.ttsGeminiOption}</option>
                    <option value="cloud">{copy.ttsCloudOption}</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-800/50">
                <button
                  type="button"
                  onClick={() => void handleTestVoiceSpeed()}
                  disabled={testingVoice}
                  className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-60 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100"
                >
                  {testingVoice ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Volume2 className="h-3.5 w-3.5" />
                  )}
                  <span>{testingVoice ? copy.testingVoice : copy.testVoiceButton}</span>
                </button>

                {voiceTestResult && (
                  <div
                    className={`flex items-center gap-1.5 text-xs ${
                      voiceTestResult.ok
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {voiceTestResult.ok ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                    ) : (
                      <XCircle className="h-4 w-4 shrink-0" />
                    )}
                    <span className="max-w-md break-all">{voiceTestResult.message}</span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 flex items-center justify-between text-sm font-medium text-slate-700 dark:text-slate-200">
                    <span>{copy.speechRateLabel}</span>
                    <span className="text-xs text-slate-500">{draftVoice.speechRate.toFixed(2)}x</span>
                  </label>
                  <input
                    type="range"
                    min="0.75"
                    max="1.5"
                    step="0.05"
                    value={draftVoice.speechRate}
                    onChange={(e) =>
                      setDraftVoice((prev) => ({
                        ...prev,
                        speechRate: Number(e.target.value),
                      }))
                    }
                    className="w-full accent-brand-600"
                  />
                </div>

                {draftVoice.ttsEngine === 'browser' && (
                  <div>
                    <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                      {copy.browserVoiceLabel}
                    </label>
                    <select
                      value={draftVoice.browserVoiceName || ''}
                      onChange={(e) =>
                        setDraftVoice((prev) => ({
                          ...prev,
                          browserVoiceName: e.target.value || undefined,
                        }))
                      }
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    >
                      <option value="">{copy.browserVoiceAuto}</option>
                      {[...availableBrowserVoices]
                        .sort(
                          (a, b) =>
                            scoreVoiceNaturalness(b, b.lang) -
                            scoreVoiceNaturalness(a, a.lang)
                        )
                        .map((voice) => (
                          <option key={`${voice.name}-${voice.lang}`} value={voice.name}>
                            {voice.name} ({voice.lang})
                          </option>
                        ))}
                    </select>
                  </div>
                )}
              </div>

              {(draftVoice.ttsEngine === 'gemini' || draftVoice.sttEngine === 'gemini') && (
                <div className="space-y-3 rounded-xl border border-indigo-200 bg-indigo-50/50 p-4 dark:border-indigo-900 dark:bg-indigo-950/30">
                  <div className="text-xs font-semibold text-indigo-800 dark:text-indigo-200">
                    {copy.geminiVoiceSectionTitle}
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {draftVoice.sttEngine === 'gemini' && (
                      <div>
                        <label className="mb-1 block text-xs text-slate-600 dark:text-slate-300">
                          {copy.geminiSttModelLabel}
                        </label>
                        <select
                          value={draftVoice.geminiSttModel || 'gemini-flash-latest'}
                          onChange={(e) =>
                            setDraftVoice((prev) => ({
                              ...prev,
                              geminiSttModel: e.target.value,
                            }))
                          }
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                        >
                          {GEMINI_STT_MODELS.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                    {draftVoice.ttsEngine === 'gemini' && (
                      <>
                        <div>
                          <label className="mb-1 block text-xs text-slate-600 dark:text-slate-300">
                            {copy.geminiTtsModelLabel}
                          </label>
                          <select
                            value={draftVoice.geminiTtsModel || 'gemini-2.5-flash-preview-tts'}
                            onChange={(e) =>
                              setDraftVoice((prev) => ({
                                ...prev,
                                geminiTtsModel: e.target.value,
                              }))
                            }
                            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                          >
                            {GEMINI_TTS_MODELS.map((m) => (
                              <option key={m} value={m}>
                                {m}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="mb-1 block text-xs text-slate-600 dark:text-slate-300">
                            {copy.geminiTtsVoiceLabel}
                          </label>
                          <select
                            value={draftVoice.geminiVoice || 'Kore'}
                            onChange={(e) =>
                              setDraftVoice((prev) => ({
                                ...prev,
                                geminiVoice: e.target.value,
                              }))
                            }
                            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                          >
                            {GEMINI_TTS_VOICES.map((v) => (
                              <option key={v.id} value={v.id}>
                                {v.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </>
                    )}
                    <div>
                      <label className="mb-1 block text-xs text-slate-600 dark:text-slate-300">
                        {copy.geminiTtsBaseUrlLabel}
                      </label>
                      <input
                        type="url"
                        value={
                          draftVoice.geminiTtsBaseUrl ||
                          'https://generativelanguage.googleapis.com/v1beta'
                        }
                        onChange={(e) =>
                          setDraftVoice((prev) => ({
                            ...prev,
                            geminiTtsBaseUrl: e.target.value,
                          }))
                        }
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-slate-600 dark:text-slate-300">
                        {copy.geminiTtsApiKeyLabel}
                      </label>
                      <div className="relative">
                        <input
                          type={showVoiceKey ? 'text' : 'password'}
                          value={draftVoice.geminiTtsApiKey || ''}
                          onChange={(e) =>
                            setDraftVoice((prev) => ({
                              ...prev,
                              geminiTtsApiKey: e.target.value,
                            }))
                          }
                          placeholder="AIza... (optional)"
                          className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-2.5 pr-8 text-xs dark:border-slate-700 dark:bg-slate-900"
                        />
                        <button
                          type="button"
                          onClick={() => setShowVoiceKey((v) => !v)}
                          aria-label={showVoiceKey ? copy.hideKeyAria : copy.showKeyAria}
                          className="absolute right-2 top-1.5 text-slate-400"
                        >
                          {showVoiceKey ? (
                            <EyeOff className="h-3.5 w-3.5" />
                          ) : (
                            <Eye className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                  {draftVoice.ttsEngine === 'gemini' && (
                    <p className="rounded-lg bg-indigo-100/70 px-2.5 py-1.5 text-[11px] leading-relaxed text-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-200">
                      {copy.geminiTtsLatencyTip}
                    </p>
                  )}
                </div>
              )}

              {(draftVoice.sttEngine === 'cloud' || draftVoice.ttsEngine === 'cloud') && (
                <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/50">
                  <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    {copy.cloudVoiceSectionTitle}
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs text-slate-600 dark:text-slate-300">
                        {copy.cloudBaseUrlLabel}
                      </label>
                      <input
                        type="url"
                        value={draftVoice.cloudBaseUrl || 'https://api.openai.com/v1'}
                        onChange={(e) =>
                          setDraftVoice((prev) => ({ ...prev, cloudBaseUrl: e.target.value }))
                        }
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-slate-600 dark:text-slate-300">
                        {copy.cloudApiKeyLabel}
                      </label>
                      <div className="relative">
                        <input
                          type={showVoiceKey ? 'text' : 'password'}
                          value={draftVoice.cloudApiKey || ''}
                          onChange={(e) =>
                            setDraftVoice((prev) => ({ ...prev, cloudApiKey: e.target.value }))
                          }
                          placeholder="sk-..."
                          className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-2.5 pr-8 text-xs dark:border-slate-700 dark:bg-slate-900"
                        />
                        <button
                          type="button"
                          onClick={() => setShowVoiceKey((v) => !v)}
                          aria-label={showVoiceKey ? copy.hideKeyAria : copy.showKeyAria}
                          className="absolute right-2 top-1.5 text-slate-400"
                        >
                          {showVoiceKey ? (
                            <EyeOff className="h-3.5 w-3.5" />
                          ) : (
                            <Eye className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-slate-600 dark:text-slate-300">
                        {copy.cloudTtsVoiceLabel}
                      </label>
                      <input
                        type="text"
                        value={draftVoice.cloudVoice || 'alloy'}
                        onChange={(e) =>
                          setDraftVoice((prev) => ({ ...prev, cloudVoice: e.target.value }))
                        }
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-slate-600 dark:text-slate-300">
                        {copy.cloudModelsLabel}
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={draftVoice.cloudTtsModel || 'gpt-4o-mini-tts'}
                          onChange={(e) =>
                            setDraftVoice((prev) => ({
                              ...prev,
                              cloudTtsModel: e.target.value,
                            }))
                          }
                          placeholder={copy.cloudTtsPlaceholder}
                          className="w-1/2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                        />
                        <input
                          type="text"
                          value={draftVoice.cloudSttModel || 'whisper-1'}
                          onChange={(e) =>
                            setDraftVoice((prev) => ({
                              ...prev,
                              cloudSttModel: e.target.value,
                            }))
                          }
                          placeholder={copy.cloudSttPlaceholder}
                          className="w-1/2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 px-6 py-4 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {copy.cancel}
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="rounded-xl bg-brand-600 px-5 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-brand-700"
          >
            {copy.save}
          </button>
        </div>
      </div>
    </div>
  );
}
