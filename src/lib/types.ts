export type LlmProviderId = 'gemini' | 'openai' | 'anthropic' | 'openai-compatible';

export type UiLocale = 'en' | 'zh-CN' | 'zh-TW' | 'ja';

export interface ProviderConfig {
  provider: LlmProviderId;
  model: string;
  apiKey?: string;
  baseUrl?: string;
  presetId?: string;
}

export type ServerProviderStatus = Record<LlmProviderId, boolean>;

export type SttEngine = 'browser' | 'gemini' | 'cloud';
export type TtsEngine = 'browser' | 'gemini' | 'cloud';

export interface SpeechTranscriptMeta {
  detectedLanguage?: string;
  usedOffTargetLanguage?: boolean;
  speakerNeed?:
    | 'normal'
    | 'did_not_understand'
    | 'stuck_expression'
    | 'accidental_language_switch';
}

export interface CandidateLanguageAlert {
  detectedLanguage: string;
  usedOffTargetLanguage: boolean;
  needsRescue: boolean;
  reason:
    | 'off_target_language'
    | 'mixed_language'
    | 'did_not_understand'
    | 'stuck_expression';
}

export interface VoiceSettings {
  autoSpeak: boolean;
  sttEngine: SttEngine;
  ttsEngine: TtsEngine;
  speechRate: number;
  browserVoiceName?: string;
  autoSendOnSilence: boolean;
  handsFreeMode: boolean;
  silenceTimeoutMs: number;
  bargeInEnabled: boolean;
  geminiSttModel?: string;
  geminiVoice?: string;
  geminiTtsModel?: string;
  geminiTtsBaseUrl?: string;
  geminiTtsApiKey?: string;
  cloudVoice?: string;
  cloudBaseUrl?: string;
  cloudApiKey?: string;
  cloudTtsModel?: string;
  cloudSttModel?: string;
}

export type InterviewLanguage =
  | 'en-US'
  | 'zh-CN'
  | 'zh-TW'
  | 'ja-JP'
  | 'ko-KR'
  | 'es-ES'
  | 'fr-FR'
  | 'de-DE'
  | 'bilingual-en-zh';

export type InterviewType =
  | 'hr'
  | 'technical'
  | 'system-design'
  | 'behavioral'
  | 'hiring-manager'
  | 'product'
  | 'executive'
  | 'general';
export type InterviewerStyle = 'friendly' | 'rigorous' | 'challenging';
export type SeniorityLevel = 'intern' | 'junior' | 'mid' | 'senior' | 'staff';

export interface InterviewStageConfig {
  id: string;
  type: InterviewType;
  title?: string;
  rounds: number;
  style: InterviewerStyle;
  voiceName?: string;
}

export interface NonNativeCoachConfig {
  enabled: boolean;
  nativeLanguage: InterviewLanguage;
  autoFeedback: boolean;
}

export interface InterviewConfig {
  targetRole: string;
  company?: string;
  seniority: SeniorityLevel;
  interviewType: InterviewType;
  style: InterviewerStyle;
  language: InterviewLanguage;
  maxRounds: number;
  multiStageEnabled?: boolean;
  stages?: InterviewStageConfig[];
  resumeText: string;
  jobDescription: string;
  nonNativeCoach?: NonNativeCoachConfig;
}

export interface PhraseUpgrade {
  original: string;
  improved: string;
  explanation: string;
}

export interface LanguageFeedback {
  fluencyScore: number;
  naturalRewrite: string;
  upgrades: PhraseUpgrade[];
  tip: string;
  detectedLanguage?: string;
  offTargetLanguage?: boolean;
  questionClarification?: string;
  recoveryPhrases?: string[];
  nextStepGuide?: string;
}

export interface ExpressSuggestion {
  style: string;
  expression: string;
  note: string;
}

export interface ExpressHelperResult {
  suggestions: ExpressSuggestion[];
  keyVocabulary: Array<{ term: string; meaning: string }>;
}

export interface TranslationResult {
  translation: string;
  keyTerms: Array<{ term: string; meaning: string }>;
}

export interface SavedPhrase {
  id: string;
  expression: string;
  original?: string;
  meaning: string;
  language: InterviewLanguage;
  targetRole: string;
  createdAt: number;
}

export interface ChatMessage {
  id: string;
  role: 'interviewer' | 'candidate';
  content: string;
  timestamp: number;
  stageId?: string;
  stageType?: InterviewType;
  stageIndex?: number;
  stageTotal?: number;
  hint?: string;
  languageFeedback?: LanguageFeedback;
  languageAlert?: CandidateLanguageAlert;
  translation?: TranslationResult;
}

export interface EvaluationDimensions {
  technicalDepth: number;
  roleFit: number;
  communication: number;
  problemSolving: number;
  resumeAlignment: number;
}

export interface QuestionReview {
  question: string;
  candidateSummary: string;
  feedback: string;
  suggestedImprovement: string;
}

export interface LanguageCoachingReport {
  fluencyScore: number;
  vocabularyScore: number;
  grammarClarityScore: number;
  overallLanguageFeedback: string;
  recurringIssues: string[];
  keyUpgrades: Array<{
    original: string;
    polished: string;
    nativeNote: string;
  }>;
}

export type HireRecommendation = 'Strong Hire' | 'Hire' | 'Lean Hire' | 'No Hire';

export interface StageEvaluationSummary {
  stageName: string;
  stageType?: InterviewType;
  score: number;
  verdict: string;
  highlights: string;
  nextFocus: string;
}

export interface EvaluationReport {
  overallScore: number;
  recommendation: HireRecommendation;
  summary: string;
  dimensions: EvaluationDimensions;
  strengths: string[];
  improvements: string[];
  questionReviews: QuestionReview[];
  stageSummaries?: StageEvaluationSummary[];
  languageCoaching?: LanguageCoachingReport;
}

export interface InterviewHistoryItem {
  id: string;
  createdAt: number;
  durationSeconds: number;
  config: InterviewConfig;
  messages: ChatMessage[];
  report: EvaluationReport;
  providerLabel: string;
}
