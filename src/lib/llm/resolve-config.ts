import { PROVIDER_DEFINITIONS } from '@/lib/llm/presets';
import { validateRemoteHttpsUrl } from '@/lib/llm/validation';
import type { LlmProviderId, ProviderConfig, ServerProviderStatus } from '@/lib/types';

export interface ResolvedProviderConfig {
  provider: LlmProviderId;
  model: string;
  apiKey: string;
  baseUrl: string;
}

export class ProviderConfigurationError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = 'ProviderConfigurationError';
    this.status = status;
  }
}

function getEnvKeyForProvider(provider: LlmProviderId): string | undefined {
  switch (provider) {
    case 'gemini':
      return process.env.GEMINI_API_KEY?.trim() || undefined;
    case 'openai':
      return process.env.OPENAI_API_KEY?.trim() || undefined;
    case 'anthropic':
      return process.env.ANTHROPIC_API_KEY?.trim() || undefined;
    case 'openai-compatible':
      return process.env.OPENAI_COMPATIBLE_API_KEY?.trim() || undefined;
  }
}

export function getServerProviderStatus(): ServerProviderStatus {
  return {
    gemini: Boolean(process.env.GEMINI_API_KEY?.trim()),
    openai: Boolean(process.env.OPENAI_API_KEY?.trim()),
    anthropic: Boolean(process.env.ANTHROPIC_API_KEY?.trim()),
    'openai-compatible': Boolean(process.env.OPENAI_COMPATIBLE_API_KEY?.trim()),
  };
}

export function resolveRuntimeProviderConfig(input: ProviderConfig): ResolvedProviderConfig {
  const def = PROVIDER_DEFINITIONS[input.provider];

  const apiKey = input.apiKey?.trim() || getEnvKeyForProvider(input.provider);
  if (!apiKey) {
    throw new ProviderConfigurationError(
      `Missing ${def.label} API key. Enter your key in Model Settings or set ${def.envVarHint} in .env.local.`,
      400
    );
  }

  let rawBaseUrl = input.baseUrl?.trim();
  if (!rawBaseUrl) {
    rawBaseUrl =
      input.provider === 'openai-compatible'
        ? process.env.OPENAI_COMPATIBLE_BASE_URL?.trim() || def.defaultBaseUrl
        : def.defaultBaseUrl;
  }

  const urlCheck = validateRemoteHttpsUrl(rawBaseUrl);
  if (!urlCheck.ok) {
    throw new ProviderConfigurationError(urlCheck.error, 400);
  }

  const model =
    input.model.trim() ||
    (input.provider === 'openai-compatible'
      ? process.env.OPENAI_COMPATIBLE_MODEL?.trim() || def.defaultModel
      : def.defaultModel);

  if (!model) {
    throw new ProviderConfigurationError('Please specify a cloud model ID.', 400);
  }

  return {
    provider: input.provider,
    model,
    apiKey,
    baseUrl: urlCheck.url,
  };
}

export function resolveVoiceCloudConfig(params: {
  cloudBaseUrl?: string;
  cloudApiKey?: string;
  fallbackProviderApiKey?: string;
}): { baseUrl: string; apiKey: string } {
  const rawBaseUrl = params.cloudBaseUrl?.trim() || 'https://api.openai.com/v1';
  const urlCheck = validateRemoteHttpsUrl(rawBaseUrl);
  if (!urlCheck.ok) {
    throw new ProviderConfigurationError(urlCheck.error, 400);
  }

  const apiKey =
    params.cloudApiKey?.trim() ||
    params.fallbackProviderApiKey?.trim() ||
    process.env.OPENAI_API_KEY?.trim();

  if (!apiKey) {
    throw new ProviderConfigurationError(
      'Missing cloud voice API key. Provide a key in Voice Settings or configure an OpenAI API key.',
      400
    );
  }

  return {
    baseUrl: urlCheck.url,
    apiKey,
  };
}

export function resolveGeminiTtsConfig(params: {
  geminiBaseUrl?: string;
  geminiApiKey?: string;
  fallbackProviderApiKey?: string;
}): { baseUrl: string; apiKey: string } {
  const rawBaseUrl =
    params.geminiBaseUrl?.trim() || 'https://generativelanguage.googleapis.com/v1beta';
  const urlCheck = validateRemoteHttpsUrl(rawBaseUrl);
  if (!urlCheck.ok) {
    throw new ProviderConfigurationError(urlCheck.error, 400);
  }

  const apiKey =
    params.geminiApiKey?.trim() ||
    params.fallbackProviderApiKey?.trim() ||
    process.env.GEMINI_API_KEY?.trim() ||
    process.env.GOOGLE_API_KEY?.trim();

  if (!apiKey) {
    throw new ProviderConfigurationError(
      'Missing Gemini API key for Neural Voice. Enter a Gemini key in Voice Settings or configure your Gemini provider.',
      400
    );
  }

  return {
    baseUrl: urlCheck.url,
    apiKey,
  };
}
