'use client';

import { useEffect, useRef, useState } from 'react';
import { Header, type AppView } from '@/components/Header';
import { HistoryPanel } from '@/components/HistoryPanel';
import { InterviewRoom } from '@/components/InterviewRoom';
import { PhrasebookPanel } from '@/components/PhrasebookPanel';
import { ReportView } from '@/components/ReportView';
import { SettingsModal } from '@/components/SettingsModal';
import { SetupPanel } from '@/components/SetupPanel';
import {
  DEFAULT_NATIVE_SUPPORT_LANGUAGE,
  DEFAULT_UI_LOCALE,
  getMessages,
} from '@/lib/i18n';
import {
  DEFAULT_PROVIDER_CONFIG,
  DEFAULT_VOICE_SETTINGS,
  formatProviderLabel,
} from '@/lib/llm/presets';
import { DEFAULT_INTERVIEW_CONFIG } from '@/lib/sample-data';
import {
  loadInterviewDraft,
  loadInterviewHistory,
  loadPhrasebook,
  loadProviderConfig,
  loadThemePreference,
  loadUiLocale,
  loadVoiceSettings,
  saveInterviewDraft,
  saveInterviewHistory,
  savePhrasebook,
  saveProviderConfig,
  saveThemePreference,
  saveUiLocale,
  saveVoiceSettings,
} from '@/lib/storage';
import type {
  ChatMessage,
  InterviewConfig,
  InterviewHistoryItem,
  InterviewLanguage,
  ProviderConfig,
  SavedPhrase,
  ServerProviderStatus,
  UiLocale,
  VoiceSettings,
} from '@/lib/types';

const INITIAL_SERVER_STATUS: ServerProviderStatus = {
  gemini: false,
  openai: false,
  anthropic: false,
  'openai-compatible': false,
};

export default function HomePage() {
  const [hydrated, setHydrated] = useState(false);
  const [activeView, setActiveView] = useState<AppView>('setup');
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [uiLocale, setUiLocale] = useState<UiLocale>(DEFAULT_UI_LOCALE);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [providerConfig, setProviderConfig] = useState<ProviderConfig>(
    DEFAULT_PROVIDER_CONFIG
  );
  const [voiceSettings, setVoiceSettings] = useState<VoiceSettings>(
    DEFAULT_VOICE_SETTINGS
  );
  const [serverStatus, setServerStatus] =
    useState<ServerProviderStatus>(INITIAL_SERVER_STATUS);
  const [interviewConfig, setInterviewConfig] = useState<InterviewConfig>(
    DEFAULT_INTERVIEW_CONFIG
  );

  const [sessionId, setSessionId] = useState<string>('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const latestMessagesRef = useRef<ChatMessage[]>(messages);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [evalError, setEvalError] = useState<string | null>(null);

  const [currentReportItem, setCurrentReportItem] =
    useState<InterviewHistoryItem | null>(null);
  const [history, setHistory] = useState<InterviewHistoryItem[]>([]);
  const [phrasebook, setPhrasebook] = useState<SavedPhrase[]>([]);
  const [browserVoices, setBrowserVoices] = useState<SpeechSynthesisVoice[]>([]);

  useEffect(() => {
    const loadedTheme = loadThemePreference();
    setTheme(loadedTheme);
    document.documentElement.classList.toggle('dark', loadedTheme === 'dark');

    const loadedLocale = loadUiLocale();
    setUiLocale(loadedLocale);
    document.documentElement.lang = loadedLocale;

    setProviderConfig(loadProviderConfig());
    setVoiceSettings(loadVoiceSettings());
    setInterviewConfig(loadInterviewDraft());
    setHistory(loadInterviewHistory());
    setPhrasebook(loadPhrasebook());
    setHydrated(true);

    fetch('/api/providers')
      .then((res) => res.json())
      .then((data: { serverConfigured?: ServerProviderStatus }) => {
        if (data.serverConfigured) {
          setServerStatus(data.serverConfigured);
        }
      })
      .catch(() => {
        // Ignore offline status probe failure
      });

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const updateVoices = () => {
        setBrowserVoices(window.speechSynthesis.getVoices());
      };
      updateVoices();
      window.speechSynthesis.addEventListener?.('voiceschanged', updateVoices);
      return () => {
        window.speechSynthesis.removeEventListener?.('voiceschanged', updateVoices);
      };
    }
  }, []);

  useEffect(() => {
    latestMessagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    if (activeView !== 'interview' || !sessionId) return;
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeView, sessionId]);

  const i18n = getMessages(uiLocale);
  const isModelConfigured = Boolean(
    providerConfig.apiKey?.trim() || serverStatus[providerConfig.provider]
  );

  const handleToggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    saveThemePreference(next);
    document.documentElement.classList.toggle('dark', next === 'dark');
  };

  const handleChangeUiLocale = (nextLocale: UiLocale) => {
    setUiLocale(nextLocale);
    saveUiLocale(nextLocale);
    document.documentElement.lang = nextLocale;
  };

  const handleSaveSettings = (nextProvider: ProviderConfig, nextVoice: VoiceSettings) => {
    setProviderConfig(nextProvider);
    setVoiceSettings(nextVoice);
    saveProviderConfig(nextProvider);
    saveVoiceSettings(nextVoice);
  };

  const handleInterviewConfigChange = (next: InterviewConfig) => {
    setInterviewConfig(next);
    saveInterviewDraft(next);
  };

  const handleInterviewLanguageChange = (language: InterviewLanguage) => {
    setInterviewConfig((prev) => {
      const next = { ...prev, language };
      saveInterviewDraft(next);
      return next;
    });
  };

  const handleToggleNonNativeCoach = (enabled: boolean) => {
    setInterviewConfig((prev) => {
      const next: InterviewConfig = {
        ...prev,
        nonNativeCoach: {
          enabled,
          nativeLanguage:
            prev.nonNativeCoach?.nativeLanguage ?? DEFAULT_NATIVE_SUPPORT_LANGUAGE,
          autoFeedback: prev.nonNativeCoach?.autoFeedback ?? true,
        },
      };
      saveInterviewDraft(next);
      return next;
    });
  };

  const handleSavePhrase = (phrase: Omit<SavedPhrase, 'id' | 'createdAt'>) => {
    setPhrasebook((prev) => {
      const normalizedExpr = phrase.expression.trim().toLowerCase();
      const exists = prev.some(
        (item) =>
          item.expression.trim().toLowerCase() === normalizedExpr &&
          item.language === phrase.language
      );
      if (exists) return prev;

      const created: SavedPhrase = {
        ...phrase,
        id: `phrase-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        createdAt: Date.now(),
      };
      const updated = [created, ...prev];
      savePhrasebook(updated);
      return updated;
    });
  };

  const handleDeletePhrase = (id: string) => {
    setPhrasebook((prev) => {
      const next = prev.filter((item) => item.id !== id);
      savePhrasebook(next);
      return next;
    });
  };

  const handleClearPhrasebook = () => {
    setPhrasebook([]);
    savePhrasebook([]);
  };

  const startNewInterview = () => {
    if (!isModelConfigured) {
      setSettingsOpen(true);
      return;
    }
    setEvalError(null);
    setMessages([]);
    setElapsedSeconds(0);
    setSessionId(`session-${Date.now()}`);
    setActiveView('interview');
  };

  const handleFinishInterview = async () => {
    if (messages.length === 0) return;
    setIsEvaluating(true);
    setEvalError(null);

    try {
      const res = await fetch('/api/interview/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          providerConfig,
          interviewConfig,
          messages,
        }),
      });
      const data = (await res.json()) as {
        report?: InterviewHistoryItem['report'];
        error?: string;
      };
      if (!res.ok || !data.report) {
        throw new Error(data.error || 'Failed to generate evaluation report');
      }

      const latestTranscript =
        latestMessagesRef.current.length >= messages.length
          ? latestMessagesRef.current
          : messages;

      const historyItem: InterviewHistoryItem = {
        id: sessionId || `session-${Date.now()}`,
        createdAt: Date.now(),
        durationSeconds: elapsedSeconds,
        config: interviewConfig,
        messages: latestTranscript,
        report: data.report,
        providerLabel: formatProviderLabel(providerConfig),
      };

      const updatedHistory = [historyItem, ...history];
      setHistory(updatedHistory);
      saveInterviewHistory(updatedHistory);
      setCurrentReportItem(historyItem);
      setSessionId('');
      setActiveView('report');
    } catch (err) {
      setEvalError(
        err instanceof Error ? err.message : 'Failed to generate evaluation report'
      );
    } finally {
      setIsEvaluating(false);
    }
  };

  const handleDeleteHistory = (id: string) => {
    const next = history.filter((item) => item.id !== id);
    setHistory(next);
    saveInterviewHistory(next);
  };

  const handleClearHistory = () => {
    setHistory([]);
    saveInterviewHistory([]);
  };

  if (!hydrated) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-slate-400">
        {i18n.app.loading}
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <Header
        activeView={activeView}
        hasActiveSession={Boolean(sessionId)}
        hasCurrentReport={Boolean(currentReportItem)}
        providerConfig={providerConfig}
        serverStatus={serverStatus}
        theme={theme}
        uiLocale={uiLocale}
        messages={i18n}
        phraseCount={phrasebook.length}
        historyCount={history.length}
        onNavigate={setActiveView}
        onOpenSettings={() => setSettingsOpen(true)}
        onToggleTheme={handleToggleTheme}
        onChangeUiLocale={handleChangeUiLocale}
      />

      {evalError && activeView === 'interview' && (
        <div className="mx-auto mt-3 max-w-5xl px-4 sm:px-6">
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300">
            {evalError}
          </div>
        </div>
      )}

      {activeView === 'setup' && (
        <SetupPanel
          config={interviewConfig}
          isModelConfigured={isModelConfigured}
          uiLocale={uiLocale}
          messages={i18n}
          onChange={handleInterviewConfigChange}
          onStartInterview={startNewInterview}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      )}

      {activeView === 'interview' && (
        <InterviewRoom
          key={sessionId}
          interviewConfig={interviewConfig}
          providerConfig={providerConfig}
          voiceSettings={voiceSettings}
          messages={messages}
          elapsedSeconds={elapsedSeconds}
          isEvaluating={isEvaluating}
          i18n={i18n}
          savedPhrases={phrasebook}
          onMessagesChange={setMessages}
          onVoiceSettingsChange={(nextVoice) => {
            setVoiceSettings(nextVoice);
            saveVoiceSettings(nextVoice);
          }}
          onInterviewLanguageChange={handleInterviewLanguageChange}
          onToggleNonNativeCoach={handleToggleNonNativeCoach}
          onSavePhrase={handleSavePhrase}
          onFinishInterview={() => void handleFinishInterview()}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      )}

      {activeView === 'report' && currentReportItem && (
        <ReportView
          item={currentReportItem}
          uiLocale={uiLocale}
          messages={i18n}
          voiceSettings={voiceSettings}
          providerConfig={providerConfig}
          savedPhrases={phrasebook}
          onSavePhrase={handleSavePhrase}
          onRestartSameConfig={startNewInterview}
          onBackToSetup={() => setActiveView('setup')}
          onOpenHistory={() => setActiveView('history')}
        />
      )}

      {activeView === 'phrasebook' && (
        <PhrasebookPanel
          phrases={phrasebook}
          voiceSettings={voiceSettings}
          providerConfig={providerConfig}
          messages={i18n}
          onDelete={handleDeletePhrase}
          onClearAll={handleClearPhrasebook}
          onGoSetup={() => setActiveView('setup')}
        />
      )}

      {activeView === 'history' && (
        <HistoryPanel
          items={history}
          uiLocale={uiLocale}
          messages={i18n}
          onSelect={(item) => {
            setCurrentReportItem(item);
            setActiveView('report');
          }}
          onDelete={handleDeleteHistory}
          onClearAll={handleClearHistory}
          onGoSetup={() => setActiveView('setup')}
        />
      )}

      <SettingsModal
        isOpen={settingsOpen}
        providerConfig={providerConfig}
        voiceSettings={voiceSettings}
        serverStatus={serverStatus}
        availableBrowserVoices={browserVoices}
        messages={i18n}
        onClose={() => setSettingsOpen(false)}
        onSave={handleSaveSettings}
      />
    </div>
  );
}
