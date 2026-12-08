import type { LlmProviderId, ProviderConfig, VoiceSettings } from '@/lib/types';

export interface ProviderDefinition {
  id: LlmProviderId;
  label: string;
  shortLabel: string;
  description: string;
  defaultBaseUrl: string;
  defaultModel: string;
  models: string[];
  keyPlaceholder: string;
  envVarHint: string;
}

export interface OpenAiCompatiblePreset {
  id: string;
  label: string;
  baseUrl: string;
  models: string[];
  keyPlaceholder: string;
}

export const PROVIDER_DEFINITIONS: Record<LlmProviderId, ProviderDefinition> = {
  gemini: {
    id: 'gemini',
    label: 'Google Gemini',
    shortLabel: 'Gemini',
    description: 'Google AI Studio / Gemini official cloud API',
    defaultBaseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    defaultModel: 'gemini-3.5-flash-lite',
    models: [
      'gemini-3.5-flash-lite',
      'gemini-3.5-flash',
      'gemini-flash-lite-latest',
      'gemini-flash-latest',
      'gemini-pro-latest',
    ],
    keyPlaceholder: 'AIza... or AQ....',
    envVarHint: 'GEMINI_API_KEY',
  },
  openai: {
    id: 'openai',
    label: 'OpenAI',
    shortLabel: 'OpenAI',
    description: 'OpenAI official GPT & reasoning models',
    defaultBaseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    models: ['gpt-4o-mini', 'gpt-4o', 'o3-mini'],
    keyPlaceholder: 'sk-...',
    envVarHint: 'OPENAI_API_KEY',
  },
  anthropic: {
    id: 'anthropic',
    label: 'Anthropic Claude',
    shortLabel: 'Claude',
    description: 'Anthropic official Claude Messages API',
    defaultBaseUrl: 'https://api.anthropic.com/v1',
    defaultModel: 'claude-sonnet-4-20250514',
    models: ['claude-sonnet-4-20250514', 'claude-3-5-haiku-latest'],
    keyPlaceholder: 'sk-ant-...',
    envVarHint: 'ANTHROPIC_API_KEY',
  },
  'openai-compatible': {
    id: 'openai-compatible',
    label: 'OpenAI-Compatible Cloud API',
    shortLabel: 'Compatible',
    description: 'DeepSeek, OpenRouter, Groq, Qwen, or any HTTPS cloud LLM',
    defaultBaseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    models: ['deepseek-chat', 'deepseek-reasoner'],
    keyPlaceholder: 'sk-...',
    envVarHint: 'OPENAI_COMPATIBLE_API_KEY',
  },
};

export const OPENAI_COMPATIBLE_PRESETS: OpenAiCompatiblePreset[] = [
  {
    id: 'deepseek',
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    models: ['deepseek-chat', 'deepseek-reasoner'],
    keyPlaceholder: 'sk-...',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    models: [
      'google/gemini-2.5-flash',
      'openai/gpt-4o-mini',
      'anthropic/claude-sonnet-4',
      'deepseek/deepseek-chat-v3-0324',
    ],
    keyPlaceholder: 'sk-or-v1-...',
  },
  {
    id: 'groq',
    label: 'Groq Cloud',
    baseUrl: 'https://api.groq.com/openai/v1',
    models: ['llama-3.3-70b-versatile', 'qwen-qwq-32b'],
    keyPlaceholder: 'gsk_...',
  },
  {
    id: 'qwen',
    label: 'Qwen (DashScope)',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    models: ['qwen-plus', 'qwen-max', 'qwen-turbo'],
    keyPlaceholder: 'sk-...',
  },
  {
    id: 'siliconflow',
    label: 'SiliconFlow',
    baseUrl: 'https://api.siliconflow.cn/v1',
    models: ['Qwen/Qwen2.5-72B-Instruct', 'deepseek-ai/DeepSeek-V3'],
    keyPlaceholder: 'sk-...',
  },
  {
    id: 'moonshot',
    label: 'Moonshot Kimi',
    baseUrl: 'https://api.moonshot.cn/v1',
    models: ['moonshot-v1-8k', 'moonshot-v1-32k'],
    keyPlaceholder: 'sk-...',
  },
  {
    id: 'xai',
    label: 'xAI Grok',
    baseUrl: 'https://api.x.ai/v1',
    models: ['grok-2-latest', 'grok-3-mini'],
    keyPlaceholder: 'xai-...',
  },
  {
    id: 'custom',
    label: 'Custom HTTPS Cloud Endpoint',
    baseUrl: '',
    models: [],
    keyPlaceholder: 'Enter cloud provider API key',
  },
];

export const DEFAULT_PROVIDER_CONFIG: ProviderConfig = {
  provider: 'gemini',
  model: PROVIDER_DEFINITIONS.gemini.defaultModel,
  baseUrl: PROVIDER_DEFINITIONS.gemini.defaultBaseUrl,
  apiKey: '',
  presetId: 'deepseek',
};

export const GEMINI_TTS_MODELS = [
  'gemini-2.5-flash-preview-tts',
  'gemini-2.5-flash-lite-preview-tts',
  'gemini-3.1-flash-tts-preview',
  'gemini-2.5-pro-preview-tts',
] as const;

export const GEMINI_STT_MODELS = [
  'gemini-flash-latest',
  'gemini-2.5-flash-lite',
  'gemini-3.5-flash-lite',
  'gemini-3.5-flash',
  'gemini-2.5-flash',
] as const;

export const GEMINI_TTS_VOICES = [
  { id: 'Kore', label: 'Kore — Clear & Balanced (Neutral)' },
  { id: 'Puck', label: 'Puck — Warm & Conversational (Upbeat)' },
  { id: 'Charon', label: 'Charon — Calm & Authoritative (Deep)' },
  { id: 'Zephyr', label: 'Zephyr — Bright & Friendly' },
  { id: 'Aoede', label: 'Aoede — Natural & Expressive' },
  { id: 'Fenrir', label: 'Fenrir — Crisp & Direct' },
] as const;

export const SILENCE_TIMEOUT_OPTIONS = [1500, 2500, 3500] as const;

export const DEFAULT_VOICE_SETTINGS: VoiceSettings = {
  autoSpeak: true,
  sttEngine: 'browser',
  ttsEngine: 'browser',
  speechRate: 1.0,
  autoSendOnSilence: false,
  handsFreeMode: false,
  silenceTimeoutMs: 2500,
  bargeInEnabled: true,
  geminiSttModel: 'gemini-flash-latest',
  geminiVoice: 'Kore',
  geminiTtsModel: 'gemini-2.5-flash-preview-tts',
  geminiTtsBaseUrl: 'https://generativelanguage.googleapis.com/v1beta',
  geminiTtsApiKey: '',
  cloudVoice: 'alloy',
  cloudBaseUrl: 'https://api.openai.com/v1',
  cloudApiKey: '',
  cloudTtsModel: 'gpt-4o-mini-tts',
  cloudSttModel: 'whisper-1',
};

export function formatProviderLabel(config: ProviderConfig): string {
  const def = PROVIDER_DEFINITIONS[config.provider];
  if (config.provider === 'openai-compatible' && config.presetId) {
    const preset = OPENAI_COMPATIBLE_PRESETS.find((item) => item.id === config.presetId);
    if (preset && preset.id !== 'custom') {
      return `${preset.label} · ${config.model}`;
    }
  }
  return `${def.shortLabel} · ${config.model}`;
}
