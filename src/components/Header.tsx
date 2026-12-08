'use client';

import {
  BookMarked,
  Bot,
  FileText,
  Globe,
  History,
  MessageSquareText,
  Moon,
  Settings,
  Sun,
} from 'lucide-react';
import { UI_LOCALE_OPTIONS } from '@/lib/i18n';
import type { Messages } from '@/lib/i18n/types';
import { formatProviderLabel } from '@/lib/llm/presets';
import type { ProviderConfig, ServerProviderStatus, UiLocale } from '@/lib/types';

export type AppView = 'setup' | 'interview' | 'report' | 'phrasebook' | 'history';

interface HeaderProps {
  activeView: AppView;
  hasActiveSession: boolean;
  hasCurrentReport: boolean;
  providerConfig: ProviderConfig;
  serverStatus: ServerProviderStatus;
  theme: 'light' | 'dark';
  uiLocale: UiLocale;
  messages: Messages;
  phraseCount: number;
  historyCount: number;
  onNavigate: (view: AppView) => void;
  onOpenSettings: () => void;
  onToggleTheme: () => void;
  onChangeUiLocale: (locale: UiLocale) => void;
}

export function Header({
  activeView,
  hasActiveSession,
  hasCurrentReport,
  providerConfig,
  serverStatus,
  theme,
  uiLocale,
  messages,
  phraseCount,
  historyCount,
  onNavigate,
  onOpenSettings,
  onToggleTheme,
  onChangeUiLocale,
}: HeaderProps) {
  const isModelReady = Boolean(
    providerConfig.apiKey?.trim() || serverStatus[providerConfig.provider]
  );

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-900/85">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <button
          type="button"
          onClick={() => onNavigate('setup')}
          className="flex items-center gap-2.5 text-left transition-opacity hover:opacity-85"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm shadow-brand-600/25">
            <Bot className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-base font-semibold tracking-tight text-slate-900 dark:text-white">
                {messages.app.title}
              </span>
              <span className="hidden rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300 sm:inline-block">
                {messages.app.badge}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {messages.app.subtitle}
            </p>
          </div>
        </button>

        <nav className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-100/80 p-1 dark:border-slate-800 dark:bg-slate-800/70">
          <button
            type="button"
            onClick={() => onNavigate('setup')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors sm:text-sm ${
              activeView === 'setup'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            <span>{messages.nav.setup}</span>
          </button>

          {hasActiveSession && (
            <button
              type="button"
              onClick={() => onNavigate('interview')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors sm:text-sm ${
                activeView === 'interview'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              <MessageSquareText className="h-3.5 w-3.5" />
              <span>{messages.nav.interview}</span>
            </button>
          )}

          {hasCurrentReport && (
            <button
              type="button"
              onClick={() => onNavigate('report')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors sm:text-sm ${
                activeView === 'report'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              <span>{messages.nav.report}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onNavigate('phrasebook')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors sm:text-sm ${
              activeView === 'phrasebook'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            <BookMarked className="h-3.5 w-3.5" />
            <span>{messages.nav.phrasebookCount(phraseCount)}</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('history')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors sm:text-sm ${
              activeView === 'history'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            <span>{messages.nav.historyCount(historyCount)}</span>
          </button>
        </nav>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 shadow-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
            <Globe className="h-3.5 w-3.5 text-slate-400" />
            <select
              aria-label={messages.app.uiLanguageAria}
              value={uiLocale}
              onChange={(e) => onChangeUiLocale(e.target.value as UiLocale)}
              className="cursor-pointer bg-transparent text-xs font-medium outline-none dark:bg-slate-900"
            >
              {UI_LOCALE_OPTIONS.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.nativeLabel}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={onOpenSettings}
            className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm transition-colors hover:border-brand-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-brand-600 dark:hover:bg-slate-800 sm:text-sm"
          >
            <span
              className={`h-2 w-2 rounded-full ${
                isModelReady ? 'bg-emerald-500' : 'bg-amber-500'
              }`}
            />
            <span className="max-w-[170px] truncate">
              {isModelReady
                ? formatProviderLabel(providerConfig)
                : messages.settings.configureHeaderButton}
            </span>
            <Settings className="h-3.5 w-3.5 text-slate-400" />
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={messages.app.toggleThemeAria}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </header>
  );
}
