'use client';

import { BookMarked, Trash2, Volume2 } from 'lucide-react';
import { useSpeechSynthesis } from '@/hooks/useSpeechSynthesis';
import { DEFAULT_INTERVIEW_LANGUAGE } from '@/lib/i18n';
import type { Messages } from '@/lib/i18n/types';
import type {
  ProviderConfig,
  SavedPhrase,
  VoiceSettings,
} from '@/lib/types';

interface PhrasebookPanelProps {
  phrases: SavedPhrase[];
  voiceSettings: VoiceSettings;
  providerConfig: ProviderConfig;
  messages: Messages;
  onDelete: (id: string) => void;
  onClearAll: () => void;
  onGoSetup: () => void;
}

export function PhrasebookPanel({
  phrases,
  voiceSettings,
  providerConfig,
  messages,
  onDelete,
  onClearAll,
  onGoSetup,
}: PhrasebookPanelProps) {
  const copy = messages.phrasebook;
  const tts = useSpeechSynthesis({
    engine: voiceSettings.ttsEngine,
    language: DEFAULT_INTERVIEW_LANGUAGE,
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

        {phrases.length > 0 && (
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

      {phrases.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center dark:border-slate-700 dark:bg-slate-900">
          <BookMarked className="mb-3 h-8 w-8 text-slate-400" />
          <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
            {copy.emptyTitle}
          </p>
          <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
            {copy.emptySubtitle}
          </p>
          <button
            type="button"
            onClick={onGoSetup}
            className="mt-4 rounded-xl bg-brand-600 px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-700"
          >
            {copy.goPractice}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {phrases.map((item) => (
            <div
              key={item.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                  <span className="rounded-md bg-brand-50 px-2 py-0.5 font-medium text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">
                    {messages.interviewLanguages[item.language]}
                  </span>
                  <span className="truncate">{item.targetRole}</span>
                </div>

                <p className="text-sm font-semibold leading-relaxed text-slate-900 dark:text-white">
                  {item.expression}
                </p>

                {item.original && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-medium">{copy.originalPrefix}</span>{' '}
                    <span className="line-through">{item.original}</span>
                  </p>
                )}

                {item.meaning && (
                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {item.meaning}
                  </p>
                )}
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      void tts.speak(item.expression, `${item.id}-1x`, {
                        languageOverride: item.language,
                        rateOverride: 1.0,
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                    <span>{copy.listenNormal}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      void tts.speak(item.expression, `${item.id}-slow`, {
                        languageOverride: item.language,
                        rateOverride: 0.8,
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-brand-200 bg-brand-50/70 px-2.5 py-1 text-xs font-medium text-brand-700 hover:bg-brand-100 dark:border-brand-800 dark:bg-brand-950/50 dark:text-brand-300"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                    <span>{copy.listenSlow}</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => onDelete(item.id)}
                  className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-rose-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{copy.delete}</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
