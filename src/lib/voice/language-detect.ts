import { normalizeInterviewLanguage } from '@/lib/i18n';
import type {
  CandidateLanguageAlert,
  InterviewLanguage,
  SpeechTranscriptMeta,
} from '@/lib/types';

const DID_NOT_UNDERSTAND_EN =
  /\b(i don'?t understand|didn'?t understand|didn'?t catch|can you repeat|could you repeat|say that again|what do you mean|what does .* mean|speak slower|rephrase|sorry,?\s*what)\b/i;
const STUCK_EXPRESSION_EN =
  /\b(how do i say|how to say|how can i say|i'?m not sure how to say|hard to explain in english|forgot the word)\b/i;

const DID_NOT_UNDERSTAND_ZH =
  /(沒聽懂|听不懂|沒太聽懂|不太懂|什麼意思|什么意思|聽不太懂|听不太懂|能再說一次|可以再重複|再講一遍|換個說法)/;
const STUCK_EXPRESSION_ZH =
  /(怎麼說|怎么说|不會說|不会说|不知道怎麼表達|不知道怎么表达|翻成英文|英文怎麼講|英文怎么讲|卡住了|忘記怎麼說|用中文解釋|先用中文)/;

function detectNonLatinScriptLabel(text: string): string {
  const hanCount = (text.match(/[\u4E00-\u9FFF]/g) || []).length;
  const kanaCount = (text.match(/[\u3040-\u30FF]/g) || []).length;
  const hangulCount = (text.match(/[\uAC00-\uD7AF]/g) || []).length;

  if (kanaCount >= 2) return 'Japanese';
  if (hangulCount >= 2) return 'Korean';
  if (hanCount >= 1) return 'Chinese';
  return 'Other Language';
}

export function analyzeCandidateInputLanguage(
  text: string,
  targetLanguage: InterviewLanguage,
  sttMeta?: SpeechTranscriptMeta
): CandidateLanguageAlert | null {
  const trimmed = text.trim();
  const normalizedTarget = normalizeInterviewLanguage(targetLanguage);

  const hanCount = (trimmed.match(/[\u4E00-\u9FFF]/g) || []).length;
  const kanaCount = (trimmed.match(/[\u3040-\u30FF]/g) || []).length;
  const hangulCount = (trimmed.match(/[\uAC00-\uD7AF]/g) || []).length;
  const latinCount = (trimmed.match(/[A-Za-z]/g) || []).length;

  const didNotUnderstand =
    DID_NOT_UNDERSTAND_EN.test(trimmed) ||
    DID_NOT_UNDERSTAND_ZH.test(trimmed) ||
    sttMeta?.speakerNeed === 'did_not_understand';

  const stuckExpression =
    STUCK_EXPRESSION_EN.test(trimmed) ||
    STUCK_EXPRESSION_ZH.test(trimmed) ||
    sttMeta?.speakerNeed === 'stuck_expression';

  let usedOffTarget = false;
  let detectedLanguage = sttMeta?.detectedLanguage?.trim() || '';
  let isMixed = false;

  if (
    normalizedTarget === 'en-US' ||
    normalizedTarget === 'de-DE' ||
    normalizedTarget === 'fr-FR' ||
    normalizedTarget === 'es-ES'
  ) {
    if (hanCount >= 2 || kanaCount >= 2 || hangulCount >= 2) {
      usedOffTarget = true;
      detectedLanguage = detectedLanguage || detectNonLatinScriptLabel(trimmed);
      isMixed = latinCount >= 10;
    } else if (sttMeta?.usedOffTargetLanguage) {
      usedOffTarget = true;
      detectedLanguage = detectedLanguage || 'Non-target language';
    }
  } else if (normalizedTarget === 'zh-TW' || normalizedTarget === 'zh-CN') {
    if (kanaCount >= 3) {
      usedOffTarget = true;
      detectedLanguage = 'Japanese';
      isMixed = hanCount >= 2;
    } else if (hangulCount >= 3) {
      usedOffTarget = true;
      detectedLanguage = 'Korean';
      isMixed = hanCount >= 2;
    } else if (hanCount === 0 && latinCount >= 35) {
      usedOffTarget = true;
      detectedLanguage = 'English';
    } else if (sttMeta?.usedOffTargetLanguage && hanCount === 0) {
      usedOffTarget = true;
      detectedLanguage = detectedLanguage || 'Non-target language';
    }
  } else if (normalizedTarget === 'ja-JP') {
    if (hangulCount >= 3) {
      usedOffTarget = true;
      detectedLanguage = 'Korean';
    } else if (kanaCount === 0 && hanCount >= 4) {
      usedOffTarget = true;
      detectedLanguage = 'Chinese';
    } else if (kanaCount === 0 && hanCount === 0 && latinCount >= 35) {
      usedOffTarget = true;
      detectedLanguage = 'English';
    } else if (sttMeta?.usedOffTargetLanguage) {
      usedOffTarget = true;
      detectedLanguage = detectedLanguage || 'Non-target language';
    }
  } else if (normalizedTarget === 'ko-KR') {
    if (hanCount >= 2 || kanaCount >= 2) {
      usedOffTarget = true;
      detectedLanguage = detectNonLatinScriptLabel(trimmed);
      isMixed = hangulCount >= 2;
    } else if (hangulCount === 0 && latinCount >= 35) {
      usedOffTarget = true;
      detectedLanguage = 'English';
    } else if (sttMeta?.usedOffTargetLanguage) {
      usedOffTarget = true;
      detectedLanguage = detectedLanguage || 'Non-target language';
    }
  }

  // Note: 'bilingual-en-zh' explicitly allows switching between English & Chinese.
  if (
    sttMeta?.speakerNeed === 'accidental_language_switch' &&
    normalizedTarget !== 'bilingual-en-zh'
  ) {
    usedOffTarget = true;
    detectedLanguage = detectedLanguage || detectNonLatinScriptLabel(trimmed);
  }

  if (!usedOffTarget && !didNotUnderstand && !stuckExpression) {
    return null;
  }

  const reason: CandidateLanguageAlert['reason'] = usedOffTarget
    ? isMixed
      ? 'mixed_language'
      : 'off_target_language'
    : didNotUnderstand
      ? 'did_not_understand'
      : 'stuck_expression';

  return {
    detectedLanguage: detectedLanguage || 'Unknown',
    usedOffTargetLanguage: usedOffTarget,
    needsRescue: true,
    reason,
  };
}
