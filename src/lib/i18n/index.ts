import { enMessages } from '@/lib/i18n/locales/en';
import { jaMessages } from '@/lib/i18n/locales/ja';
import { zhCNMessages } from '@/lib/i18n/locales/zh-CN';
import { zhTWMessages } from '@/lib/i18n/locales/zh-TW';
import type {
  InterviewLanguageMeta,
  Messages,
  UiLocaleOption,
} from '@/lib/i18n/types';
import type { InterviewLanguage, UiLocale } from '@/lib/types';

export const DEFAULT_UI_LOCALE: UiLocale = 'en';
export const DEFAULT_INTERVIEW_LANGUAGE: InterviewLanguage = 'en-US';
export const DEFAULT_NATIVE_SUPPORT_LANGUAGE: InterviewLanguage = 'zh-TW';

export const UI_LOCALE_OPTIONS: UiLocaleOption[] = [
  { id: 'en', nativeLabel: 'English', dateLocale: 'en-US' },
  { id: 'zh-TW', nativeLabel: '繁體中文', dateLocale: 'zh-TW' },
  { id: 'zh-CN', nativeLabel: '简体中文', dateLocale: 'zh-CN' },
  { id: 'ja', nativeLabel: '日本語', dateLocale: 'ja-JP' },
];

export const INTERVIEW_LANGUAGE_OPTIONS: InterviewLanguage[] = [
  'en-US',
  'zh-TW',
  'zh-CN',
  'ja-JP',
  'ko-KR',
  'es-ES',
  'fr-FR',
  'de-DE',
  'bilingual-en-zh',
];

export const INTERVIEW_LANGUAGE_META: Record<InterviewLanguage, InterviewLanguageMeta> = {
  'en-US': {
    id: 'en-US',
    bcp47: 'en-US',
    whisperCode: 'en',
    promptInstruction: 'Conduct the entire interview in natural, professional English.',
    openingTrigger:
      'Please begin the mock interview now with a concise greeting and your first tailored question.',
    evaluationInstruction:
      'Write all descriptive text fields inside the JSON in clear, professional English.',
  },
  'zh-CN': {
    id: 'zh-CN',
    bcp47: 'zh-CN',
    whisperCode: 'zh',
    promptInstruction:
      'Conduct the entire interview in natural, idiomatic Simplified Chinese (standard English technical acronyms may be kept where appropriate).',
    openingTrigger:
      '请现在开始模拟面试，先做一句简短开场白，然后直接提出第一个有针对性的问题。',
    evaluationInstruction:
      'Write all descriptive text fields inside the JSON in clear, professional Simplified Chinese.',
  },
  'zh-TW': {
    id: 'zh-TW',
    bcp47: 'zh-TW',
    whisperCode: 'zh',
    promptInstruction:
      'Conduct the entire interview in natural, idiomatic Traditional Chinese (Taiwan/Hong Kong professional phrasing; standard English technical terms may be kept where natural).',
    openingTrigger:
      '請現在開始模擬面試，先做一句簡短開場白，然後直接提出第一個有針對性的問題。',
    evaluationInstruction:
      'Write all descriptive text fields inside the JSON in clear, professional Traditional Chinese.',
  },
  'ja-JP': {
    id: 'ja-JP',
    bcp47: 'ja-JP',
    whisperCode: 'ja',
    promptInstruction:
      'Conduct the entire interview in natural, polite Japanese (敬語 / です・ます調, preserving standard English technical terms where natural).',
    openingTrigger:
      '模擬面接を開始してください。簡潔な挨拶のあと、最初の質問を1つだけ投げかけてください。',
    evaluationInstruction:
      'Write all descriptive text fields inside the JSON in clear, professional Japanese.',
  },
  'ko-KR': {
    id: 'ko-KR',
    bcp47: 'ko-KR',
    whisperCode: 'ko',
    promptInstruction:
      'Conduct the entire interview in natural, polite Korean (존댓말, preserving standard English technical terms where natural).',
    openingTrigger:
      '모의 면접을 시작해 주세요. 간단한 인사 후 첫 번째 질문을 해 주세요.',
    evaluationInstruction:
      'Write all descriptive text fields inside the JSON in clear, professional Korean.',
  },
  'es-ES': {
    id: 'es-ES',
    bcp47: 'es-ES',
    whisperCode: 'es',
    promptInstruction:
      'Conduct the entire interview in natural, professional Spanish.',
    openingTrigger:
      'Por favor, comienza la entrevista simulada ahora con un breve saludo y tu primera pregunta.',
    evaluationInstruction:
      'Write all descriptive text fields inside the JSON in clear, professional Spanish.',
  },
  'fr-FR': {
    id: 'fr-FR',
    bcp47: 'fr-FR',
    whisperCode: 'fr',
    promptInstruction:
      'Conduct the entire interview in natural, professional French.',
    openingTrigger:
      'Veuillez commencer l’entretien simulé maintenant avec une brève introduction et votre première question.',
    evaluationInstruction:
      'Write all descriptive text fields inside the JSON in clear, professional French.',
  },
  'de-DE': {
    id: 'de-DE',
    bcp47: 'de-DE',
    whisperCode: 'de',
    promptInstruction:
      'Conduct the entire interview in natural, professional German.',
    openingTrigger:
      'Bitte beginnen Sie das Probe-Interview jetzt mit einer kurzen Begrüßung und Ihrer ersten Frage.',
    evaluationInstruction:
      'Write all descriptive text fields inside the JSON in clear, professional German.',
  },
  'bilingual-en-zh': {
    id: 'bilingual-en-zh',
    bcp47: 'en-US',
    promptInstruction:
      'Conduct a bilingual English & Chinese interview: ask core questions primarily in English and allow natural Mandarin follow-ups or transitions, simulating an international tech team.',
    openingTrigger:
      'Please start the bilingual mock interview now with a brief greeting and your first tailored question.',
    evaluationInstruction:
      'Write all descriptive text fields inside the JSON in clear English (or match the candidate’s primary language used in the transcript).',
  },
};

const DICTIONARIES: Record<UiLocale, Messages> = {
  en: enMessages,
  'zh-CN': zhCNMessages,
  'zh-TW': zhTWMessages,
  ja: jaMessages,
};

export function getMessages(locale: UiLocale): Messages {
  return DICTIONARIES[locale] ?? enMessages;
}

export function normalizeUiLocale(raw?: string | null): UiLocale {
  if (raw === 'en' || raw === 'zh-CN' || raw === 'zh-TW' || raw === 'ja') {
    return raw;
  }
  return DEFAULT_UI_LOCALE;
}

export function normalizeInterviewLanguage(raw?: string | null): InterviewLanguage {
  if (raw === 'bilingual') {
    return 'bilingual-en-zh';
  }
  if (raw && raw in INTERVIEW_LANGUAGE_META) {
    return raw as InterviewLanguage;
  }
  return DEFAULT_INTERVIEW_LANGUAGE;
}

export function getDateLocale(uiLocale: UiLocale): string {
  return UI_LOCALE_OPTIONS.find((item) => item.id === uiLocale)?.dateLocale ?? 'en-US';
}
