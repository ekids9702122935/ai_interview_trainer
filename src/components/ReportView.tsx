'use client';

import { useState } from 'react';
import {
  Award,
  Bookmark,
  BookmarkCheck,
  Bot,
  CheckCircle2,
  Download,
  History,
  Languages,
  Layers,
  Lightbulb,
  MessageSquareText,
  RotateCcw,
  Sparkles,
  TrendingUp,
  User,
  Volume2,
} from 'lucide-react';
import { useSpeechSynthesis } from '@/hooks/useSpeechSynthesis';
import type { Messages } from '@/lib/i18n/types';
import { exportReportToMarkdown } from '@/lib/markdown-export';
import { formatDuration } from '@/lib/text-utils';
import type {
  HireRecommendation,
  InterviewHistoryItem,
  ProviderConfig,
  SavedPhrase,
  UiLocale,
  VoiceSettings,
} from '@/lib/types';

interface ReportViewProps {
  item: InterviewHistoryItem;
  uiLocale: UiLocale;
  messages: Messages;
  voiceSettings: VoiceSettings;
  providerConfig: ProviderConfig;
  savedPhrases: SavedPhrase[];
  onSavePhrase: (phrase: Omit<SavedPhrase, 'id' | 'createdAt'>) => void;
  onRestartSameConfig: () => void;
  onBackToSetup: () => void;
  onOpenHistory: () => void;
}

const RECOMMENDATION_STYLES: Record<HireRecommendation, string> = {
  'Strong Hire':
    'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
  Hire: 'border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300',
  'Lean Hire':
    'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  'No Hire':
    'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300',
};

export function ReportView({
  item,
  uiLocale,
  messages,
  voiceSettings,
  providerConfig,
  savedPhrases,
  onSavePhrase,
  onRestartSameConfig,
  onBackToSetup,
  onOpenHistory,
}: ReportViewProps) {
  const { report, config, durationSeconds, providerLabel } = item;
  const savedMessages = item.messages ?? [];
  const copy = messages.report;
  const lcCopy = copy.languageCoaching;
  const ivCopy = messages.interview;
  const [replayFilter, setReplayFilter] = useState<'all' | 'coaching'>('all');

  const tts = useSpeechSynthesis({
    engine: voiceSettings.ttsEngine,
    language: config.language,
    speechRate: voiceSettings.speechRate,
    browserVoiceName: voiceSettings.browserVoiceName,
    errorMessages: messages.interview.voiceErrors,
    geminiSettings: {
      baseUrl: voiceSettings.geminiTtsBaseUrl,
      apiKey: voiceSettings.geminiTtsApiKey,
      model: voiceSettings.geminiTtsModel,
      voice: voiceSettings.geminiVoice,
      fallbackProviderApiKey:
        providerConfig.provider === 'gemini' ? providerConfig.apiKey : undefined,
    },
    cloudSettings: {
      baseUrl: voiceSettings.cloudBaseUrl,
      apiKey: voiceSettings.cloudApiKey,
      model: voiceSettings.cloudTtsModel,
      voice: voiceSettings.cloudVoice,
      fallbackProviderApiKey:
        providerConfig.provider === 'openai' ? providerConfig.apiKey : undefined,
    },
  });

  const isPhraseSaved = (expression: string) =>
    savedPhrases.some(
      (p) =>
        p.expression.trim().toLowerCase() === expression.trim().toLowerCase() &&
        p.language === config.language
    );

  const dimensions = [
    { label: copy.dimensionLabels.technicalDepth, score: report.dimensions.technicalDepth },
    { label: copy.dimensionLabels.roleFit, score: report.dimensions.roleFit },
    { label: copy.dimensionLabels.communication, score: report.dimensions.communication },
    { label: copy.dimensionLabels.problemSolving, score: report.dimensions.problemSolving },
    { label: copy.dimensionLabels.resumeAlignment, score: report.dimensions.resumeAlignment },
  ];

  const handleDownloadMarkdown = () => {
    const markdown = exportReportToMarkdown(item, uiLocale);
    const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `interview-report-${config.targetRole.replace(/\s+/g, '-')}.md`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="rounded-lg bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">
                {config.targetRole}
              </span>
              <span
                className={`rounded-full border px-3 py-0.5 text-xs font-semibold ${
                  RECOMMENDATION_STYLES[report.recommendation]
                }`}
              >
                {report.recommendation}
              </span>
              <span className="text-xs text-slate-400">
                {copy.durationPrefix} {formatDuration(durationSeconds)} · {providerLabel}
              </span>
            </div>

            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
              {copy.title}
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {report.summary}
            </p>
          </div>

          <div className="flex shrink-0 flex-col items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 px-8 py-5 dark:border-slate-800 dark:bg-slate-800/50">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {copy.overallScoreLabel}
            </span>
            <span className="mt-1 text-4xl font-extrabold tracking-tight text-brand-600 dark:text-brand-400">
              {report.overallScore}
            </span>
            <span className="text-xs text-slate-400">/ 100</span>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap gap-2.5 border-t border-slate-200 pt-4 dark:border-slate-800">
          <button
            type="button"
            onClick={handleDownloadMarkdown}
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-brand-700 sm:text-sm"
          >
            <Download className="h-4 w-4" />
            <span>{copy.exportMarkdown}</span>
          </button>

          <button
            type="button"
            onClick={onRestartSameConfig}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 sm:text-sm"
          >
            <RotateCcw className="h-4 w-4" />
            <span>{copy.restartSameConfig}</span>
          </button>

          <button
            type="button"
            onClick={onBackToSetup}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 sm:text-sm"
          >
            {copy.editSetup}
          </button>

          <button
            type="button"
            onClick={onOpenHistory}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 sm:text-sm"
          >
            <History className="h-4 w-4" />
            <span>{copy.viewHistory}</span>
          </button>

          {report.stageSummaries && report.stageSummaries.length > 0 && (
        <div className="rounded-2xl border border-indigo-200/80 bg-indigo-50/40 p-5 shadow-sm dark:border-indigo-900/60 dark:bg-indigo-950/20">
          <h2 className="mb-3 flex items-center gap-2 text-base font-semibold text-indigo-950 dark:text-indigo-200">
            <Layers className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            <span>{copy.stageBreakdownHeading}</span>
          </h2>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {report.stageSummaries.map((stage, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-indigo-200/80 bg-white p-4 text-xs dark:border-indigo-900/50 dark:bg-slate-900/80"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-semibold text-slate-900 dark:text-white">
                    {stage.stageName}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="rounded-full bg-indigo-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                      {stage.score} / 100
                    </span>
                    <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-medium text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-300">
                      {stage.verdict}
                    </span>
                  </div>
                </div>
                {stage.highlights && (
                  <p className="mt-2 leading-relaxed text-slate-600 dark:text-slate-300">
                    <strong className="text-slate-800 dark:text-slate-100">
                      {copy.stageHighlightsLabel}:{' '}
                    </strong>
                    {stage.highlights}
                  </p>
                )}
                {stage.nextFocus && (
                  <p className="mt-1.5 leading-relaxed text-brand-700 dark:text-brand-300">
                    <strong>{copy.stageNextFocusLabel}: </strong>
                    {stage.nextFocus}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {savedMessages.length > 0 && (
            <a
              href="#full-transcript-replay"
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2 text-xs font-medium text-indigo-700 transition-colors hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-300 sm:text-sm"
            >
              <MessageSquareText className="h-4 w-4" />
              <span>
                {copy.jumpToReplay} ({savedMessages.length})
              </span>
            </a>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-5">
          <div className="mb-4 flex items-center gap-2">
            <Award className="h-4 w-4 text-brand-600 dark:text-brand-400" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              {copy.dimensionsHeading}
            </h2>
          </div>

          <div className="space-y-4">
            {dimensions.map((dim) => (
              <div key={dim.label}>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-200">
                    {dim.label}
                  </span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {dim.score}
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full bg-brand-600 transition-all duration-500"
                    style={{ width: `${dim.score}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:col-span-7">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-3 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {copy.strengthsHeading}
              </h2>
            </div>
            <ul className="space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
              {report.strengths.length > 0 ? (
                report.strengths.map((point, idx) => (
                  <li key={idx} className="flex gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                    <span>{point}</span>
                  </li>
                ))
              ) : (
                <li className="text-slate-400">{copy.noStrengths}</li>
              )}
            </ul>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-3 flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-amber-500" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {copy.improvementsHeading}
              </h2>
            </div>
            <ul className="space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
              {report.improvements.length > 0 ? (
                report.improvements.map((point, idx) => (
                  <li key={idx} className="flex gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
                    <span>{point}</span>
                  </li>
                ))
              ) : (
                <li className="text-slate-400">{copy.noImprovements}</li>
              )}
            </ul>
          </div>
        </div>
      </div>

      {/* Non-Native Language & Fluency Assessment */}
      {report.languageCoaching && (
        <div className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-5 shadow-sm dark:border-indigo-900/70 dark:bg-indigo-950/20">
          <div className="mb-4 flex items-center gap-2">
            <Languages className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              {lcCopy.heading}
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {[
              { label: lcCopy.fluencyLabel, score: report.languageCoaching.fluencyScore },
              {
                label: lcCopy.vocabularyLabel,
                score: report.languageCoaching.vocabularyScore,
              },
              {
                label: lcCopy.grammarLabel,
                score: report.languageCoaching.grammarClarityScore,
              },
            ].map((metric) => (
              <div
                key={metric.label}
                className="rounded-xl border border-indigo-200/70 bg-white p-3.5 dark:border-indigo-900/60 dark:bg-slate-900/80"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-200">
                    {metric.label}
                  </span>
                  <span className="font-bold text-indigo-600 dark:text-indigo-400">
                    {metric.score} / 100
                  </span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full bg-indigo-600"
                    style={{ width: `${metric.score}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          {report.languageCoaching.overallLanguageFeedback && (
            <p className="mt-4 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
              {report.languageCoaching.overallLanguageFeedback}
            </p>
          )}

          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="rounded-xl border border-indigo-200/70 bg-white p-4 dark:border-indigo-900/60 dark:bg-slate-900/80 lg:col-span-4">
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                {lcCopy.recurringHeading}
              </h3>
              <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                {report.languageCoaching.recurringIssues.length > 0 ? (
                  report.languageCoaching.recurringIssues.map((issue, idx) => (
                    <li key={idx} className="flex gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-500" />
                      <span>{issue}</span>
                    </li>
                  ))
                ) : (
                  <li className="text-slate-400">{lcCopy.noRecurring}</li>
                )}
              </ul>
            </div>

            <div className="rounded-xl border border-indigo-200/70 bg-white p-4 dark:border-indigo-900/60 dark:bg-slate-900/80 lg:col-span-8">
              <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                {lcCopy.upgradesHeading}
              </h3>
              <div className="space-y-2.5">
                {report.languageCoaching.keyUpgrades.map((up, idx) => (
                  <div
                    key={idx}
                    className="flex flex-wrap items-start justify-between gap-2 rounded-lg border border-slate-200/80 bg-slate-50/70 p-3 text-xs dark:border-slate-800 dark:bg-slate-800/50"
                  >
                    <div className="flex-1 space-y-1">
                      {up.original && (
                        <div className="text-slate-500 dark:text-slate-400">
                          <span className="font-medium">{lcCopy.originalLabel}</span>{' '}
                          <span className="line-through">{up.original}</span>
                        </div>
                      )}
                      <div className="font-semibold text-slate-900 dark:text-white">
                        <span className="font-medium text-emerald-600 dark:text-emerald-400">
                          {lcCopy.polishedLabel}
                        </span>{' '}
                        {up.polished}
                      </div>
                      {up.nativeNote && (
                        <div className="text-slate-600 dark:text-slate-300">
                          {up.nativeNote}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          void tts.speak(up.polished, `rep-${idx}-1x`, {
                            languageOverride: config.language,
                            rateOverride: 1.0,
                          })
                        }
                        className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] dark:border-slate-700 dark:bg-slate-900"
                      >
                        <Volume2 className="h-3 w-3" />
                        <span>{lcCopy.listenNormal}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void tts.speak(up.polished, `rep-${idx}-slow`, {
                            languageOverride: config.language,
                            rateOverride: 0.8,
                          })
                        }
                        className="inline-flex items-center gap-1 rounded border border-brand-200 bg-brand-50 px-2 py-1 text-[11px] text-brand-700 dark:border-brand-800 dark:bg-brand-950/60 dark:text-brand-300"
                      >
                        <Volume2 className="h-3 w-3" />
                        <span>{lcCopy.listenSlow}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onSavePhrase({
                            expression: up.polished,
                            original: up.original,
                            meaning: up.nativeNote,
                            language: config.language,
                            targetRole: config.targetRole,
                          })
                        }
                        disabled={isPhraseSaved(up.polished)}
                        className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900"
                      >
                        {isPhraseSaved(up.polished) ? (
                          <>
                            <BookmarkCheck className="h-3 w-3 text-emerald-500" />
                            <span>{lcCopy.savedPhrase}</span>
                          </>
                        ) : (
                          <>
                            <Bookmark className="h-3 w-3" />
                            <span>{lcCopy.savePhrase}</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h2 className="mb-4 text-base font-semibold text-slate-900 dark:text-white">
          {copy.reviewsHeading}
        </h2>

        {report.questionReviews.length === 0 ? (
          <p className="text-sm text-slate-400">{copy.noReviews}</p>
        ) : (
          <div className="space-y-4">
            {report.questionReviews.map((review, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40"
              >
                <div className="font-semibold text-slate-900 dark:text-white">
                  Q{idx + 1}. {review.question}
                </div>
                <div className="mt-2.5 grid grid-cols-1 gap-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300 md:grid-cols-3">
                  <div>
                    <span className="mb-0.5 block font-semibold text-slate-700 dark:text-slate-200">
                      {copy.candidateSummaryLabel}
                    </span>
                    {review.candidateSummary || '—'}
                  </div>
                  <div>
                    <span className="mb-0.5 block font-semibold text-slate-700 dark:text-slate-200">
                      {copy.interviewerFeedbackLabel}
                    </span>
                    {review.feedback || '—'}
                  </div>
                  <div>
                    <span className="mb-0.5 block font-semibold text-brand-700 dark:text-brand-300">
                      {copy.suggestedImprovementLabel}
                    </span>
                    {review.suggestedImprovement || '—'}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {report.stageSummaries && report.stageSummaries.length > 0 && (
        <div className="rounded-2xl border border-indigo-200/80 bg-indigo-50/40 p-5 shadow-sm dark:border-indigo-900/60 dark:bg-indigo-950/20">
          <h2 className="mb-3 flex items-center gap-2 text-base font-semibold text-indigo-950 dark:text-indigo-200">
            <Layers className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            <span>{copy.stageBreakdownHeading}</span>
          </h2>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {report.stageSummaries.map((stage, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-indigo-200/80 bg-white p-4 text-xs dark:border-indigo-900/50 dark:bg-slate-900/80"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-semibold text-slate-900 dark:text-white">
                    {stage.stageName}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="rounded-full bg-indigo-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                      {stage.score} / 100
                    </span>
                    <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-medium text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-300">
                      {stage.verdict}
                    </span>
                  </div>
                </div>
                {stage.highlights && (
                  <p className="mt-2 leading-relaxed text-slate-600 dark:text-slate-300">
                    <strong className="text-slate-800 dark:text-slate-100">
                      {copy.stageHighlightsLabel}:{' '}
                    </strong>
                    {stage.highlights}
                  </p>
                )}
                {stage.nextFocus && (
                  <p className="mt-1.5 leading-relaxed text-brand-700 dark:text-brand-300">
                    <strong>{copy.stageNextFocusLabel}: </strong>
                    {stage.nextFocus}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {savedMessages.length > 0 && (
        <div
          id="full-transcript-replay"
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-white">
                <MessageSquareText className="h-4 w-4 text-brand-500" />
                <span>{copy.transcriptReplayHeading}</span>
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {copy.transcriptReplaySubheading}
              </p>
            </div>

            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs dark:border-slate-700 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setReplayFilter('all')}
                className={`rounded-lg px-2.5 py-1 font-medium transition-colors ${
                  replayFilter === 'all'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                }`}
              >
                {copy.filterAllTurns} ({savedMessages.length})
              </button>
              <button
                type="button"
                onClick={() => setReplayFilter('coaching')}
                className={`rounded-lg px-2.5 py-1 font-medium transition-colors ${
                  replayFilter === 'coaching'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                }`}
              >
                {copy.filterCoachAndHints}
              </button>
            </div>
          </div>

          {(() => {
            const filtered =
              replayFilter === 'all'
                ? savedMessages
                : savedMessages.filter(
                    (m) =>
                      Boolean(m.hint) ||
                      Boolean(m.translation) ||
                      Boolean(m.languageFeedback) ||
                      Boolean(m.languageAlert)
                  );

            if (filtered.length === 0) {
              return <p className="text-sm text-slate-400">{copy.noFilteredTurns}</p>;
            }

            return (
              <div className="space-y-4">
                {filtered.map((msg, idx) => {
                  const isInterviewer = msg.role === 'interviewer';
                  const prevStageIndex = idx > 0 ? filtered[idx - 1]?.stageIndex : undefined;
                  const showStageHeader =
                    (config.multiStageEnabled || (msg.stageIndex ?? 0) > 0) &&
                    msg.stageType &&
                    (idx === 0 || msg.stageIndex !== prevStageIndex);

                  return (
                    <div key={msg.id || idx} className="space-y-2">
                      {showStageHeader && msg.stageType && (
                        <div className="flex items-center gap-2 pt-2 text-[11px] font-semibold uppercase tracking-wide text-indigo-700 dark:text-indigo-300">
                          <span className="h-px flex-1 bg-indigo-200 dark:bg-indigo-900/60" />
                          <span>
                            {ivCopy.stageDivider(
                              (msg.stageIndex ?? 0) + 1,
                              messages.setup.interviewTypeOptions[msg.stageType]
                            )}
                          </span>
                          <span className="h-px flex-1 bg-indigo-200 dark:bg-indigo-900/60" />
                        </div>
                      )}
                      <div
                        className={`rounded-xl border p-4 ${
                        isInterviewer
                          ? 'border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-800/40'
                          : 'border-indigo-200/80 bg-indigo-50/30 dark:border-indigo-900/50 dark:bg-indigo-950/20'
                      }`}
                    >
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs font-semibold">
                          <span
                            className={`flex h-6 w-6 items-center justify-center rounded-lg ${
                              isInterviewer
                                ? 'bg-brand-600 text-white'
                                : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
                            }`}
                          >
                            {isInterviewer ? (
                              <Bot className="h-3.5 w-3.5" />
                            ) : (
                              <User className="h-3.5 w-3.5" />
                            )}
                          </span>
                          <span className="text-slate-800 dark:text-slate-100">
                            {isInterviewer
                              ? ivCopy.speakerInterviewer
                              : ivCopy.speakerCandidate}
                          </span>
                        </div>

                        {tts.isSupported && (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                void tts.speak(msg.content, `replay-${msg.id}-1x`, {
                                  languageOverride: config.language,
                                  rateOverride: 1.0,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                            >
                              <Volume2 className="h-3 w-3" />
                              <span>{lcCopy.listenNormal}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void tts.speak(msg.content, `replay-${msg.id}-08x`, {
                                  languageOverride: config.language,
                                  rateOverride: 0.8,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded border border-brand-200 bg-brand-50 px-2 py-0.5 text-[11px] text-brand-700 hover:bg-brand-100 dark:border-brand-800 dark:bg-brand-950/60 dark:text-brand-300"
                            >
                              <span>{lcCopy.listenSlow}</span>
                            </button>
                          </div>
                        )}
                      </div>

                      <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-800 dark:text-slate-100">
                        {msg.content}
                      </p>

                      {msg.translation && (
                        <div className="mt-3 rounded-lg border border-slate-200 bg-white p-3 text-xs dark:border-slate-700 dark:bg-slate-900/80">
                          <div className="font-semibold text-brand-700 dark:text-brand-300">
                            {ivCopy.translationLabel}
                          </div>
                          <p className="mt-1 leading-relaxed text-slate-700 dark:text-slate-200">
                            {msg.translation.translation}
                          </p>
                          {msg.translation.keyTerms.length > 0 && (
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {msg.translation.keyTerms.map((term, tIdx) => (
                                <span
                                  key={tIdx}
                                  className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] dark:border-slate-700 dark:bg-slate-800"
                                >
                                  <strong>{term.term}</strong>: {term.meaning}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      {msg.hint && (
                        <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50/80 p-3 text-xs text-amber-900 dark:border-amber-900/70 dark:bg-amber-950/30 dark:text-amber-100">
                          <div className="flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-300">
                            <Lightbulb className="h-3.5 w-3.5" />
                            <span>{copy.savedHintLabel}</span>
                          </div>
                          <p className="mt-1 whitespace-pre-wrap leading-relaxed">
                            {msg.hint}
                          </p>
                        </div>
                      )}

                      {msg.languageAlert && (
                        <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                          <span>
                            {msg.languageAlert.usedOffTargetLanguage
                              ? ivCopy.offTargetLoggedBadge(
                                  msg.languageAlert.detectedLanguage
                                )
                              : ivCopy.confusedOrStuckBadge}
                          </span>
                        </div>
                      )}

                      {msg.languageFeedback && (
                        <div className="mt-3 space-y-2.5 rounded-lg border border-indigo-200/80 bg-white p-3.5 text-xs dark:border-indigo-900/60 dark:bg-slate-900/80">
                          <div className="flex flex-wrap items-center gap-2">
                            <Sparkles className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                            <span className="font-semibold text-indigo-900 dark:text-indigo-200">
                              {msg.languageAlert?.needsRescue ||
                              msg.languageFeedback.offTargetLanguage
                                ? ivCopy.rescueCardHeading
                                : ivCopy.coachHeading}
                            </span>
                            <span className="rounded-full bg-indigo-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                              {ivCopy.fluencyScore(msg.languageFeedback.fluencyScore)}
                            </span>
                          </div>

                          {msg.languageFeedback.questionClarification && (
                            <div className="rounded-lg border border-amber-200/80 bg-amber-50/50 p-2.5 dark:border-amber-900/50 dark:bg-amber-950/20">
                              <div className="font-semibold text-amber-700 dark:text-amber-300">
                                {ivCopy.questionClarificationLabel}
                              </div>
                              <p className="mt-0.5 leading-relaxed text-slate-700 dark:text-slate-200">
                                {msg.languageFeedback.questionClarification}
                              </p>
                            </div>
                          )}

                          {msg.languageFeedback.nextStepGuide && (
                            <div className="rounded-lg border border-emerald-200/80 bg-emerald-50/40 p-2.5 dark:border-emerald-900/50 dark:bg-emerald-950/20">
                              <div className="font-semibold text-emerald-700 dark:text-emerald-300">
                                {ivCopy.nextStepGuideLabel}
                              </div>
                              <p className="mt-0.5 leading-relaxed text-slate-700 dark:text-slate-200">
                                {msg.languageFeedback.nextStepGuide}
                              </p>
                            </div>
                          )}

                          <div className="rounded-lg border border-indigo-100 bg-slate-50/80 p-2.5 dark:border-indigo-900/40 dark:bg-slate-800/50">
                            <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                              <span className="font-semibold text-indigo-700 dark:text-indigo-300">
                                {ivCopy.polishedLabel}
                              </span>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    void tts.speak(
                                      msg.languageFeedback!.naturalRewrite,
                                      `replay-coach-${msg.id}-1x`,
                                      {
                                        languageOverride: config.language,
                                        rateOverride: 1.0,
                                      }
                                    )
                                  }
                                  className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[11px] dark:border-slate-700 dark:bg-slate-900"
                                >
                                  <Volume2 className="h-3 w-3" />
                                  <span>{lcCopy.listenNormal}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void tts.speak(
                                      msg.languageFeedback!.naturalRewrite,
                                      `replay-coach-${msg.id}-slow`,
                                      {
                                        languageOverride: config.language,
                                        rateOverride: 0.8,
                                      }
                                    )
                                  }
                                  className="inline-flex items-center gap-1 rounded border border-brand-200 bg-brand-50 px-1.5 py-0.5 text-[11px] text-brand-700 dark:border-brand-800 dark:bg-brand-950/60 dark:text-brand-300"
                                >
                                  <Volume2 className="h-3 w-3" />
                                  <span>{lcCopy.listenSlow}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onSavePhrase({
                                      expression: msg.languageFeedback!.naturalRewrite,
                                      original: msg.content,
                                      meaning: msg.languageFeedback!.tip,
                                      language: config.language,
                                      targetRole: config.targetRole,
                                    })
                                  }
                                  disabled={isPhraseSaved(
                                    msg.languageFeedback.naturalRewrite
                                  )}
                                  className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[11px] disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900"
                                >
                                  {isPhraseSaved(msg.languageFeedback.naturalRewrite) ? (
                                    <>
                                      <BookmarkCheck className="h-3 w-3 text-emerald-500" />
                                      <span>{lcCopy.savedPhrase}</span>
                                    </>
                                  ) : (
                                    <>
                                      <Bookmark className="h-3 w-3" />
                                      <span>{lcCopy.savePhrase}</span>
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
                                  {ivCopy.recoveryPhrasesLabel}
                                </div>
                                {msg.languageFeedback.recoveryPhrases.map(
                                  (phrase, pIdx) => (
                                    <div
                                      key={pIdx}
                                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200/70 bg-amber-50/40 px-2.5 py-1.5 dark:border-amber-900/50 dark:bg-amber-950/20"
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
                                              `replay-rec-${msg.id}-${pIdx}`,
                                              {
                                                languageOverride: config.language,
                                                rateOverride: 0.85,
                                              }
                                            )
                                          }
                                          className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] dark:border-slate-700 dark:bg-slate-900"
                                        >
                                          {lcCopy.listenNormal}
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            onSavePhrase({
                                              expression: phrase,
                                              meaning:
                                                msg.languageFeedback?.tip ||
                                                copy.savedHintLabel,
                                              language: config.language,
                                              targetRole: config.targetRole,
                                            })
                                          }
                                          disabled={isPhraseSaved(phrase)}
                                          className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900"
                                        >
                                          {isPhraseSaved(phrase)
                                            ? lcCopy.savedPhrase
                                            : lcCopy.savePhrase}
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
                                {ivCopy.upgradesLabel}
                              </div>
                              {msg.languageFeedback.upgrades.map((up, uIdx) => (
                                <div
                                  key={uIdx}
                                  className="flex flex-wrap items-start justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1.5 dark:border-slate-800 dark:bg-slate-800/50"
                                >
                                  <div>
                                    {up.original && (
                                      <span className="mr-1.5 text-slate-400 line-through">
                                        {up.original}
                                      </span>
                                    )}
                                    <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                                      → {up.improved}
                                    </span>
                                    {up.explanation && (
                                      <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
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
                                          `replay-up-${msg.id}-${uIdx}`,
                                          {
                                            languageOverride: config.language,
                                            rateOverride: 0.85,
                                          }
                                        )
                                      }
                                      className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] dark:border-slate-700 dark:bg-slate-900"
                                    >
                                      {lcCopy.listenSlow}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onSavePhrase({
                                          expression: up.improved,
                                          original: up.original,
                                          meaning: up.explanation,
                                          language: config.language,
                                          targetRole: config.targetRole,
                                        })
                                      }
                                      disabled={isPhraseSaved(up.improved)}
                                      className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900"
                                    >
                                      {isPhraseSaved(up.improved)
                                        ? lcCopy.savedPhrase
                                        : lcCopy.savePhrase}
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}

                          {msg.languageFeedback.tip && (
                            <p className="text-[11px] text-indigo-900 dark:text-indigo-200">
                              <strong>{ivCopy.tipLabel}</strong> {msg.languageFeedback.tip}
                            </p>
                          )}
                        </div>
                      )}
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
}
