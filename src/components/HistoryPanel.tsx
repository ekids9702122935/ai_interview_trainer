'use client';

import { ArrowRight, Clock, Trash2 } from 'lucide-react';
import { getDateLocale } from '@/lib/i18n';
import type { Messages } from '@/lib/i18n/types';
import { formatDuration } from '@/lib/text-utils';
import type { InterviewHistoryItem, UiLocale } from '@/lib/types';

interface HistoryPanelProps {
  items: InterviewHistoryItem[];
  uiLocale: UiLocale;
  messages: Messages;
  onSelect: (item: InterviewHistoryItem) => void;
  onDelete: (id: string) => void;
  onClearAll: () => void;
  onGoSetup: () => void;
}

export function HistoryPanel({
  items,
  uiLocale,
  messages,
  onSelect,
  onDelete,
  onClearAll,
  onGoSetup,
}: HistoryPanelProps) {
  const copy = messages.history;
  const dateLocale = getDateLocale(uiLocale);

  return (
    <div className="mx-auto max-w-5xl space-y-5 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            {copy.heading}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {copy.subheading}
          </p>
        </div>

        {items.length > 0 && (
          <button
            type="button"
            onClick={onClearAll}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 px-3.5 py-2 text-xs font-medium text-rose-600 transition-colors hover:bg-rose-50 dark:border-rose-900 dark:text-rose-400 dark:hover:bg-rose-950/50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>{copy.clearAll}</span>
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center dark:border-slate-700 dark:bg-slate-900">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {copy.emptyMessage}
          </p>
          <button
            type="button"
            onClick={onGoSetup}
            className="mt-4 rounded-xl bg-brand-600 px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-700"
          >
            {copy.startFirst}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {items.map((item) => (
            <div
              key={item.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-shadow hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                      {item.config.targetRole}
                    </h2>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span>{new Date(item.createdAt).toLocaleString(dateLocale)}</span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {formatDuration(item.durationSeconds)}
                      </span>
                      <span>·</span>
                      <span>{item.providerLabel}</span>
                    </div>
                  </div>

                  <div className="rounded-xl bg-brand-50 px-3 py-1.5 text-center dark:bg-brand-950/60">
                    <div className="text-lg font-bold leading-none text-brand-600 dark:text-brand-400">
                      {item.report.overallScore}
                    </div>
                    <div className="mt-0.5 text-[10px] text-brand-700 dark:text-brand-300">
                      {item.report.recommendation}
                    </div>
                  </div>
                </div>

                <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {item.report.summary}
                </p>

                {(() => {
                  const turnsCount = item.messages?.length ?? 0;
                  const tipsCount =
                    item.messages?.filter(
                      (m) =>
                        Boolean(m.hint) ||
                        Boolean(m.translation) ||
                        Boolean(m.languageFeedback) ||
                        Boolean(m.languageAlert)
                    ).length ?? 0;
                  if (turnsCount === 0) return null;
                  return (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {item.config.multiStageEnabled &&
                        (item.config.stages?.length ?? 0) > 1 && (
                          <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                            {copy.multiStageBadge(item.config.stages!.length)}
                          </span>
                        )}
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {copy.savedTurnsBadge(turnsCount, tipsCount)}
                      </span>
                    </div>
                  );
                })()}
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => onDelete(item.id)}
                  className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-rose-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{copy.delete}</span>
                </button>

                <button
                  type="button"
                  onClick={() => onSelect(item)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:text-brand-700 dark:text-brand-400"
                >
                  <span>{copy.viewReport}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
