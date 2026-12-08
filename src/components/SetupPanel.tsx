'use client';

import { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Briefcase,
  FileUp,
  Languages,
  Layers,
  Loader2,
  Mic,
  Play,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  DEFAULT_NATIVE_SUPPORT_LANGUAGE,
  INTERVIEW_LANGUAGE_OPTIONS,
} from '@/lib/i18n';
import type { Messages } from '@/lib/i18n/types';
import {
  INTERVIEW_TYPE_ORDER,
  MULTI_STAGE_PRESETS,
  type MultiStagePresetId,
  STAGE_DEFAULT_VOICES,
  clonePresetStages,
  createCustomStage,
  getEffectiveStages,
} from '@/lib/interview/stages';
import { getSamplePresets } from '@/lib/sample-data';
import type {
  InterviewConfig,
  InterviewLanguage,
  InterviewerStyle,
  InterviewType,
  SeniorityLevel,
  UiLocale,
} from '@/lib/types';

interface SetupPanelProps {
  config: InterviewConfig;
  isModelConfigured: boolean;
  uiLocale: UiLocale;
  messages: Messages;
  onChange: (next: InterviewConfig) => void;
  onStartInterview: () => void;
  onOpenSettings: () => void;
}

export function SetupPanel({
  config,
  isModelConfigured,
  uiLocale,
  messages,
  onChange,
  onStartInterview,
  onOpenSettings,
}: SetupPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [parsingFile, setParsingFile] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);

  const presets = getSamplePresets(uiLocale);
  const copy = messages.setup;
  const activeStages = getEffectiveStages(config);
  const totalStageRounds = activeStages.reduce((sum, st) => sum + st.rounds, 0);

  const toggleMultiStage = (enabled: boolean) => {
    if (!enabled) {
      onChange({ ...config, multiStageEnabled: false });
      return;
    }
    const existingStages =
      config.stages && config.stages.length > 0
        ? config.stages
        : clonePresetStages('standard-3');
    onChange({
      ...config,
      multiStageEnabled: true,
      stages: existingStages,
    });
  };

  const applyLoopPreset = (presetId: MultiStagePresetId) => {
    onChange({
      ...config,
      multiStageEnabled: true,
      stages: clonePresetStages(presetId),
    });
  };

  const updateStage = (
    idx: number,
    patch: Partial<{
      type: InterviewType;
      rounds: number;
      style: InterviewerStyle;
    }>
  ) => {
    const next = activeStages.map((stage, i) => {
      if (i !== idx) return stage;
      const nextType = patch.type ?? stage.type;
      return {
        ...stage,
        ...patch,
        voiceName: STAGE_DEFAULT_VOICES[nextType],
      };
    });
    onChange({ ...config, multiStageEnabled: true, stages: next });
  };

  const moveStage = (idx: number, delta: -1 | 1) => {
    const targetIdx = idx + delta;
    if (targetIdx < 0 || targetIdx >= activeStages.length) return;
    const next = [...activeStages];
    [next[idx], next[targetIdx]] = [next[targetIdx], next[idx]];
    onChange({ ...config, multiStageEnabled: true, stages: next });
  };

  const removeStage = (idx: number) => {
    if (activeStages.length <= 1) return;
    const next = activeStages.filter((_, i) => i !== idx);
    onChange({ ...config, multiStageEnabled: true, stages: next });
  };

  const addStage = () => {
    if (activeStages.length >= 8) return;
    const nextType = activeStages.some((st) => st.type === 'hr')
      ? 'hiring-manager'
      : 'hr';
    onChange({
      ...config,
      multiStageEnabled: true,
      stages: [...activeStages, createCustomStage(nextType, activeStages.length)],
    });
  };

  const handleResumeFile = async (file: File) => {
    setUploadError(null);
    setParsingFile(true);
    try {
      const formData = new FormData();
      formData.append('file', file);

      const res = await fetch('/api/parse-resume', {
        method: 'POST',
        body: formData,
      });
      const data = (await res.json()) as {
        text?: string;
        fileName?: string;
        error?: string;
      };
      if (!res.ok) {
        setUploadError(data.error || copy.uploadFailedFallback);
        return;
      }

      onChange({ ...config, resumeText: data.text ?? '' });
      setUploadedFileName(data.fileName || file.name);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : copy.uploadFailedFallback);
    } finally {
      setParsingFile(false);
    }
  };

  const applySample = (presetId: string) => {
    const preset = presets.find((item) => item.id === presetId);
    if (!preset) return;
    setUploadError(null);
    setUploadedFileName(null);
    onChange({ ...preset.config });
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            {copy.heading}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {copy.subheading}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
            <Sparkles className="h-3.5 w-3.5 text-brand-500" />
            <span>{copy.quickTryLabel}</span>
          </span>
          {presets.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => applySample(preset.id)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-brand-300 hover:bg-brand-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-brand-600"
            >
              {preset.shortLabel}
            </button>
          ))}
        </div>
      </div>

      {!isModelConfigured && (
        <div className="flex flex-col items-start justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 px-5 py-3.5 text-sm text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200 sm:flex-row sm:items-center">
          <div>{copy.missingModelWarning}</div>
          <button
            type="button"
            onClick={onOpenSettings}
            className="shrink-0 rounded-xl bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-amber-700"
          >
            {copy.configureNow}
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {copy.resumeHeading}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {copy.resumeSubheading}
              </p>
            </div>
            {config.resumeText && (
              <button
                type="button"
                onClick={() => {
                  setUploadedFileName(null);
                  onChange({ ...config, resumeText: '' });
                }}
                className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-slate-500 transition-colors hover:bg-slate-100 hover:text-rose-600 dark:hover:bg-slate-800"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>{copy.clear}</span>
              </button>
            )}
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              const file = e.dataTransfer.files?.[0];
              if (file) void handleResumeFile(file);
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`mb-3 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-5 text-center transition-colors ${
              dragActive
                ? 'border-brand-500 bg-brand-50/70 dark:bg-brand-950/30'
                : 'border-slate-200 bg-slate-50/60 hover:border-brand-400 dark:border-slate-700 dark:bg-slate-800/40'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.txt,.md,.markdown"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleResumeFile(file);
                e.target.value = '';
              }}
            />
            {parsingFile ? (
              <div className="flex items-center gap-2 text-sm text-brand-600 dark:text-brand-400">
                <Loader2 className="h-5 w-5 animate-spin" />
                <span>{copy.parsingResume}</span>
              </div>
            ) : (
              <>
                <FileUp className="mb-1.5 h-6 w-6 text-slate-400" />
                <div className="text-xs font-medium text-slate-700 dark:text-slate-200">
                  {copy.dropzoneTitle}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-400">
                  {uploadedFileName
                    ? copy.dropzoneLoaded(uploadedFileName)
                    : copy.dropzoneFormats}
                </div>
              </>
            )}
          </div>

          {uploadError && (
            <div className="mb-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300">
              {uploadError}
            </div>
          )}

          <textarea
            value={config.resumeText}
            onChange={(e) => onChange({ ...config, resumeText: e.target.value })}
            placeholder={copy.resumePlaceholder}
            rows={13}
            className="w-full flex-1 resize-y rounded-xl border border-slate-200 bg-white p-3 text-sm leading-relaxed text-slate-900 outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-950/70 dark:text-slate-100"
          />

          <div className="mt-2 flex items-center justify-between text-xs text-slate-400">
            <span>{copy.charCount(config.resumeText.length)}</span>
            <span>{copy.resumeOptionalHint}</span>
          </div>
        </div>

        <div className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-7">
          <div className="mb-4 flex items-center gap-2">
            <Briefcase className="h-4 w-4 text-brand-600 dark:text-brand-400" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              {copy.roleSettingsHeading}
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                {copy.targetRoleLabel}
              </label>
              <input
                type="text"
                value={config.targetRole}
                onChange={(e) => onChange({ ...config, targetRole: e.target.value })}
                placeholder={copy.targetRolePlaceholder}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-950/70 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                {copy.companyLabel}
              </label>
              <input
                type="text"
                value={config.company || ''}
                onChange={(e) => onChange({ ...config, company: e.target.value })}
                placeholder={copy.companyPlaceholder}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-950/70 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                {copy.seniorityLabel}
              </label>
              <select
                value={config.seniority}
                onChange={(e) =>
                  onChange({ ...config, seniority: e.target.value as SeniorityLevel })
                }
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-950/70 dark:text-slate-100"
              >
                {(['intern', 'junior', 'mid', 'senior', 'staff'] as SeniorityLevel[]).map(
                  (level) => (
                    <option key={level} value={level}>
                      {copy.seniorityOptions[level]}
                    </option>
                  )
                )}
              </select>
            </div>

            {!config.multiStageEnabled && (
              <>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    {copy.interviewTypeLabel}
                  </label>
                  <select
                    value={config.interviewType}
                    onChange={(e) =>
                      onChange({ ...config, interviewType: e.target.value as InterviewType })
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-950/70 dark:text-slate-100"
                  >
                    {INTERVIEW_TYPE_ORDER.map((type) => (
                      <option key={type} value={type}>
                        {copy.interviewTypeOptions[type]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    {copy.styleLabel}
                  </label>
                  <select
                    value={config.style}
                    onChange={(e) =>
                      onChange({ ...config, style: e.target.value as InterviewerStyle })
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-950/70 dark:text-slate-100"
                  >
                    {(['friendly', 'rigorous', 'challenging'] as InterviewerStyle[]).map(
                      (style) => (
                        <option key={style} value={style}>
                          {copy.styleOptions[style]}
                        </option>
                      )
                    )}
                  </select>
                </div>
              </>
            )}

            <div
              className={`grid gap-3 ${
                config.multiStageEnabled ? 'sm:col-span-2 grid-cols-1' : 'grid-cols-2'
              }`}
            >
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  {copy.languageLabel}
                </label>
                <select
                  value={config.language}
                  onChange={(e) =>
                    onChange({ ...config, language: e.target.value as InterviewLanguage })
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-950/70 dark:text-slate-100"
                >
                  {INTERVIEW_LANGUAGE_OPTIONS.map((lang) => (
                    <option key={lang} value={lang}>
                      {messages.interviewLanguages[lang]}
                    </option>
                  ))}
                </select>
              </div>

              {!config.multiStageEnabled && (
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    {copy.roundsLabel}
                  </label>
                  <select
                    value={config.maxRounds}
                    onChange={(e) =>
                      onChange({ ...config, maxRounds: Number(e.target.value) })
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-950/70 dark:text-slate-100"
                  >
                    <option value={3}>{copy.roundOptions[3]}</option>
                    <option value={5}>{copy.roundOptions[5]}</option>
                    <option value={6}>{copy.roundOptions[6]}</option>
                    <option value={8}>{copy.roundOptions[8]}</option>
                    <option value={12}>{copy.roundOptions[12]}</option>
                  </select>
                </div>
              )}
            </div>
          </div>

          {/* Multi-Stage Interview Loop & HR Pipeline Builder */}
          <div className="mt-4 rounded-xl border border-indigo-200/80 bg-indigo-50/40 p-3.5 dark:border-indigo-900/60 dark:bg-indigo-950/20">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="max-w-md">
                <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-white">
                  <Layers className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                  <span>{copy.multiStage.heading}</span>
                </div>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                  {copy.multiStage.description}
                </p>
              </div>

              <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs dark:border-slate-700 dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() => toggleMultiStage(false)}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                    !config.multiStageEnabled
                      ? 'bg-brand-600 text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                  }`}
                >
                  {copy.multiStage.singleMode}
                </button>
                <button
                  type="button"
                  onClick={() => toggleMultiStage(true)}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                    config.multiStageEnabled
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                  }`}
                >
                  {copy.multiStage.multiMode}
                </button>
              </div>
            </div>

            {config.multiStageEnabled && (
              <div className="mt-3 space-y-3 border-t border-indigo-200/70 pt-3 dark:border-indigo-900/50">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {copy.multiStage.presetsLabel}
                  </span>
                  {MULTI_STAGE_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyLoopPreset(preset.id)}
                      className="rounded-lg border border-indigo-200 bg-white px-2 py-1 text-[11px] font-medium text-indigo-700 transition-colors hover:bg-indigo-50 dark:border-indigo-800 dark:bg-slate-900 dark:text-indigo-300 dark:hover:bg-indigo-950/60"
                    >
                      {copy.multiStage.presets[preset.id]}
                    </button>
                  ))}
                </div>

                <div className="space-y-2">
                  {activeStages.map((stage, idx) => (
                    <div
                      key={stage.id}
                      className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white p-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                    >
                      <span className="min-w-[54px] rounded bg-indigo-50 px-2 py-1 text-center font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                        {copy.multiStage.stageNumber(idx + 1)}
                      </span>

                      <select
                        value={stage.type}
                        onChange={(e) =>
                          updateStage(idx, { type: e.target.value as InterviewType })
                        }
                        className="min-w-[180px] flex-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-900 outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      >
                        {INTERVIEW_TYPE_ORDER.map((type) => (
                          <option key={type} value={type}>
                            {copy.interviewTypeOptions[type]}
                          </option>
                        ))}
                      </select>

                      <select
                        value={stage.style}
                        onChange={(e) =>
                          updateStage(idx, { style: e.target.value as InterviewerStyle })
                        }
                        className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-900 outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      >
                        {(['friendly', 'rigorous', 'challenging'] as InterviewerStyle[]).map(
                          (style) => (
                            <option key={style} value={style}>
                              {copy.styleOptions[style]}
                            </option>
                          )
                        )}
                      </select>

                      <select
                        value={stage.rounds}
                        onChange={(e) =>
                          updateStage(idx, { rounds: Number(e.target.value) })
                        }
                        className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-900 outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      >
                        {[2, 3, 4, 5, 6].map((n) => (
                          <option key={n} value={n}>
                            {n} {copy.multiStage.roundsShort}
                          </option>
                        ))}
                      </select>

                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => moveStage(idx, -1)}
                          disabled={idx === 0}
                          aria-label={copy.multiStage.moveUpAria}
                          className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30 dark:hover:bg-slate-800"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveStage(idx, 1)}
                          disabled={idx === activeStages.length - 1}
                          aria-label={copy.multiStage.moveDownAria}
                          className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30 dark:hover:bg-slate-800"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeStage(idx)}
                          disabled={activeStages.length <= 1}
                          aria-label={copy.multiStage.removeAria}
                          className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30 dark:hover:bg-rose-950/40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={addStage}
                    disabled={activeStages.length >= 8}
                    className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-50 disabled:opacity-40 dark:border-indigo-800 dark:bg-slate-900 dark:text-indigo-300"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{copy.multiStage.addStage.replace(/^\+\s*/, '')}</span>
                  </button>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {copy.multiStage.totalSummary(activeStages.length, totalStageRounds)} ·{' '}
                    {copy.multiStage.voiceAutoNote}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="mt-4 flex flex-1 flex-col">
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
              {copy.jdLabel}
            </label>
            <textarea
              value={config.jobDescription}
              onChange={(e) => onChange({ ...config, jobDescription: e.target.value })}
              placeholder={copy.jdPlaceholder}
              rows={7}
              className="w-full flex-1 resize-y rounded-xl border border-slate-200 bg-white p-3 text-sm leading-relaxed text-slate-900 outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-950/70 dark:text-slate-100"
            />
          </div>

          {/* Non-Native Speaker Practice Mode */}
          <div className="mt-4 rounded-xl border border-brand-200/80 bg-brand-50/40 p-3.5 dark:border-brand-900/60 dark:bg-brand-950/20">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="max-w-md">
                <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-white">
                  <Languages className="h-4 w-4 text-brand-600 dark:text-brand-400" />
                  <span>{copy.nonNative.heading}</span>
                </div>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                  {copy.nonNative.description}
                </p>
              </div>

              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 shadow-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
                <input
                  type="checkbox"
                  checked={Boolean(config.nonNativeCoach?.enabled)}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      nonNativeCoach: {
                        enabled: e.target.checked,
                        nativeLanguage:
                          config.nonNativeCoach?.nativeLanguage ??
                          DEFAULT_NATIVE_SUPPORT_LANGUAGE,
                        autoFeedback: config.nonNativeCoach?.autoFeedback ?? true,
                      },
                    })
                  }
                  className="h-4 w-4 accent-brand-600"
                />
                <span>{copy.nonNative.enableLabel}</span>
              </label>
            </div>

            {config.nonNativeCoach?.enabled && (
              <div className="mt-3 grid grid-cols-1 gap-3 border-t border-brand-200/60 pt-3 dark:border-brand-900/50 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    {copy.nonNative.nativeLanguageLabel}
                  </label>
                  <select
                    value={config.nonNativeCoach.nativeLanguage}
                    onChange={(e) =>
                      onChange({
                        ...config,
                        nonNativeCoach: {
                          enabled: true,
                          nativeLanguage: e.target.value as InterviewLanguage,
                          autoFeedback: config.nonNativeCoach?.autoFeedback ?? true,
                        },
                      })
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    {INTERVIEW_LANGUAGE_OPTIONS.map((lang) => (
                      <option key={lang} value={lang}>
                        {messages.interviewLanguages[lang]}
                      </option>
                    ))}
                  </select>
                </div>

                <label className="flex cursor-pointer items-center gap-2 self-end rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={config.nonNativeCoach.autoFeedback}
                    onChange={(e) =>
                      onChange({
                        ...config,
                        nonNativeCoach: {
                          enabled: true,
                          nativeLanguage:
                            config.nonNativeCoach?.nativeLanguage ??
                            DEFAULT_NATIVE_SUPPORT_LANGUAGE,
                          autoFeedback: e.target.checked,
                        },
                      })
                    }
                    className="h-3.5 w-3.5 accent-brand-600"
                  />
                  <span>{copy.nonNative.autoFeedbackLabel}</span>
                </label>
              </div>
            )}
          </div>

          <div className="mt-5 flex flex-col items-stretch justify-between gap-3 border-t border-slate-200 pt-4 dark:border-slate-800 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <Mic className="h-4 w-4 text-brand-500" />
              <span>{copy.voiceHint}</span>
            </div>

            <button
              type="button"
              onClick={onStartInterview}
              disabled={!config.targetRole.trim()}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm shadow-brand-600/20 transition-all hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Play className="h-4 w-4" />
              <span>{copy.startButton}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
