import {
  DEFAULT_NATIVE_SUPPORT_LANGUAGE,
  DEFAULT_UI_LOCALE,
  normalizeInterviewLanguage,
  normalizeUiLocale,
} from '@/lib/i18n';
import {
  DEFAULT_PROVIDER_CONFIG,
  DEFAULT_VOICE_SETTINGS,
  PROVIDER_DEFINITIONS,
} from '@/lib/llm/presets';
import { getEffectiveStages } from '@/lib/interview/stages';
import { DEFAULT_INTERVIEW_CONFIG } from '@/lib/sample-data';
import type {
  InterviewConfig,
  InterviewHistoryItem,
  NonNativeCoachConfig,
  ProviderConfig,
  SavedPhrase,
  UiLocale,
  VoiceSettings,
} from '@/lib/types';

const KEYS = {
  provider: 'ait.provider.v1',
  voice: 'ait.voice.v1',
  draft: 'ait.draft.v1',
  history: 'ait.history.v1',
  theme: 'ait.theme.v1',
  locale: 'ait.locale.v1',
  phrasebook: 'ait.phrasebook.v1',
} as const;

const DEFAULT_NON_NATIVE_COACH: NonNativeCoachConfig = {
  enabled: false,
  nativeLanguage: DEFAULT_NATIVE_SUPPORT_LANGUAGE,
  autoFeedback: true,
};

function safeReadJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors in restricted browser contexts
  }
}

export function loadProviderConfig(): ProviderConfig {
  const stored = safeReadJson<Partial<ProviderConfig>>(KEYS.provider, {});
  const merged = { ...DEFAULT_PROVIDER_CONFIG, ...stored };
  if (
    merged.provider === 'gemini' &&
    (merged.model === 'gemini-2.5-flash' || merged.model === 'gemini-2.0-flash')
  ) {
    merged.model = PROVIDER_DEFINITIONS.gemini.defaultModel;
  }
  return merged;
}

export function saveProviderConfig(config: ProviderConfig): void {
  safeWriteJson(KEYS.provider, config);
}

export function loadVoiceSettings(): VoiceSettings {
  const stored = safeReadJson<Partial<VoiceSettings>>(KEYS.voice, {});
  return { ...DEFAULT_VOICE_SETTINGS, ...stored };
}

export function saveVoiceSettings(settings: VoiceSettings): void {
  safeWriteJson(KEYS.voice, settings);
}

export function loadInterviewDraft(): InterviewConfig {
  const stored = safeReadJson<Partial<InterviewConfig>>(KEYS.draft, {});
  const coachRaw = stored.nonNativeCoach;
  const merged: InterviewConfig = {
    ...DEFAULT_INTERVIEW_CONFIG,
    ...stored,
    language: normalizeInterviewLanguage(stored.language),
    multiStageEnabled: Boolean(stored.multiStageEnabled),
    nonNativeCoach: {
      enabled: Boolean(coachRaw?.enabled ?? DEFAULT_NON_NATIVE_COACH.enabled),
      nativeLanguage: normalizeInterviewLanguage(
        coachRaw?.nativeLanguage ?? DEFAULT_NON_NATIVE_COACH.nativeLanguage
      ),
      autoFeedback:
        typeof coachRaw?.autoFeedback === 'boolean'
          ? coachRaw.autoFeedback
          : DEFAULT_NON_NATIVE_COACH.autoFeedback,
    },
  };
  if (merged.multiStageEnabled) {
    merged.stages = getEffectiveStages(merged);
  }
  return merged;
}

export function saveInterviewDraft(config: InterviewConfig): void {
  safeWriteJson(KEYS.draft, config);
}

export function loadInterviewHistory(): InterviewHistoryItem[] {
  const stored = safeReadJson<InterviewHistoryItem[]>(KEYS.history, []);
  return Array.isArray(stored) ? stored : [];
}

export function saveInterviewHistory(items: InterviewHistoryItem[]): void {
  safeWriteJson(KEYS.history, items.slice(0, 30));
}

export function loadPhrasebook(): SavedPhrase[] {
  const stored = safeReadJson<SavedPhrase[]>(KEYS.phrasebook, []);
  return Array.isArray(stored) ? stored : [];
}

export function savePhrasebook(items: SavedPhrase[]): void {
  safeWriteJson(KEYS.phrasebook, items.slice(0, 200));
}

export function loadThemePreference(): 'light' | 'dark' {
  if (typeof window === 'undefined') return 'light';
  const stored = window.localStorage.getItem(KEYS.theme);
  if (stored === 'dark' || stored === 'light') return stored;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function saveThemePreference(theme: 'light' | 'dark'): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(KEYS.theme, theme);
}

export function loadUiLocale(): UiLocale {
  if (typeof window === 'undefined') return DEFAULT_UI_LOCALE;
  return normalizeUiLocale(window.localStorage.getItem(KEYS.locale));
}

export function saveUiLocale(locale: UiLocale): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(KEYS.locale, locale);
}
