import { z } from 'zod';

const BLOCKED_EXACT_HOSTS = new Set([
  'localhost',
  '0.0.0.0',
  '127.0.0.1',
  '::',
  '::1',
  '0:0:0:0:0:0:0:1',
  'metadata.google.internal',
]);

const BLOCKED_HOST_SUFFIXES = ['.localhost', '.local', '.internal', '.localdomain', '.home.arpa'];

function isPrivateOrReservedIpv4(hostname: string): boolean {
  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(hostname);
  if (!ipv4Match) {
    return false;
  }

  const octets = ipv4Match.slice(1).map((part) => Number(part));
  if (octets.some((octet) => Number.isNaN(octet) || octet < 0 || octet > 255)) {
    return true;
  }

  const [a, b] = octets;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;

  return false;
}

function isObfuscatedNumericIp(hostname: string): boolean {
  if (/^\d+$/.test(hostname)) return true;
  if (/^0x[0-9a-f]+$/i.test(hostname)) return true;
  const parts = hostname.split('.');
  if (
    parts.length >= 2 &&
    parts.length <= 4 &&
    parts.every((part) => /^(0x[0-9a-f]+|0[0-7]+|\d+)$/i.test(part))
  ) {
    if (parts.some((part) => part.startsWith('0x') || (part.length > 1 && part.startsWith('0')))) {
      return true;
    }
    if (parts.length < 4) {
      return true;
    }
  }
  return false;
}

function isPrivateIpv6(hostname: string): boolean {
  const cleaned = hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!cleaned.includes(':')) {
    return false;
  }

  if (cleaned === '::' || cleaned === '::1' || cleaned === '0:0:0:0:0:0:0:1') {
    return true;
  }
  if (cleaned.startsWith('fe80:') || cleaned.startsWith('fc') || cleaned.startsWith('fd')) {
    return true;
  }
  if (cleaned.startsWith('::ffff:')) {
    const mapped = cleaned.slice('::ffff:'.length);
    if (BLOCKED_EXACT_HOSTS.has(mapped) || isPrivateOrReservedIpv4(mapped)) {
      return true;
    }
  }
  return false;
}

export function validateRemoteHttpsUrl(
  rawUrl: string
): { ok: true; url: string } | { ok: false; error: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return {
      ok: false,
      error: 'Base URL cannot be empty. Only public HTTPS cloud endpoints are supported.',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      ok: false,
      error: 'Invalid Base URL format. Please enter a complete https:// URL.',
    };
  }

  if (parsed.protocol !== 'https:') {
    return {
      ok: false,
      error:
        'Only https:// online cloud LLM endpoints are supported. http:// and local models are not allowed.',
    };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, error: 'Base URL must not contain embedded credentials.' };
  }

  if (parsed.search || parsed.hash) {
    return { ok: false, error: 'Base URL must not contain query strings or hash fragments.' };
  }

  const normalizedHost = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!normalizedHost) {
    return { ok: false, error: 'Base URL is missing a valid hostname.' };
  }

  if (
    BLOCKED_EXACT_HOSTS.has(normalizedHost) ||
    BLOCKED_HOST_SUFFIXES.some((suffix) => normalizedHost.endsWith(suffix)) ||
    isPrivateOrReservedIpv4(normalizedHost) ||
    isObfuscatedNumericIp(normalizedHost) ||
    isPrivateIpv6(parsed.hostname)
  ) {
    return {
      ok: false,
      error:
        'Security restriction: localhost, private IP ranges, and local model URLs are blocked. Use a public HTTPS cloud endpoint.',
    };
  }

  const cleanPath = parsed.pathname.replace(/\/+$/, '');
  return { ok: true, url: `${parsed.origin}${cleanPath}` };
}

export const providerConfigSchema = z.object({
  provider: z.enum(['gemini', 'openai', 'anthropic', 'openai-compatible']),
  model: z.string().trim().min(1, 'Please select or enter a model ID').max(160),
  apiKey: z.string().trim().max(500).optional(),
  baseUrl: z.string().trim().max(400).optional(),
  presetId: z.string().trim().max(64).optional(),
});

export const interviewLanguageSchema = z.preprocess(
  (val) => (val === 'bilingual' ? 'bilingual-en-zh' : val),
  z.enum([
    'en-US',
    'zh-CN',
    'zh-TW',
    'ja-JP',
    'ko-KR',
    'es-ES',
    'fr-FR',
    'de-DE',
    'bilingual-en-zh',
  ])
);

export const nonNativeCoachSchema = z.object({
  enabled: z.boolean(),
  nativeLanguage: interviewLanguageSchema,
  autoFeedback: z.boolean(),
});

export const interviewTypeSchema = z.enum([
  'hr',
  'technical',
  'system-design',
  'behavioral',
  'hiring-manager',
  'product',
  'executive',
  'general',
]);

export const interviewStageSchema = z.object({
  id: z.string().min(1).max(80),
  type: interviewTypeSchema,
  title: z.string().trim().max(100).optional(),
  rounds: z.number().int().min(1).max(12),
  style: z.enum(['friendly', 'rigorous', 'challenging']),
  voiceName: z.string().trim().max(64).optional(),
});

export const interviewConfigSchema = z.object({
  targetRole: z.string().trim().min(1, 'Target role is required').max(120),
  company: z.string().trim().max(120).optional().default(''),
  seniority: z.enum(['intern', 'junior', 'mid', 'senior', 'staff']),
  interviewType: interviewTypeSchema,
  style: z.enum(['friendly', 'rigorous', 'challenging']),
  language: interviewLanguageSchema,
  maxRounds: z.number().int().min(1).max(20),
  multiStageEnabled: z.boolean().optional(),
  stages: z.array(interviewStageSchema).max(8).optional(),
  resumeText: z.string().max(30000).default(''),
  jobDescription: z.string().max(15000).default(''),
  nonNativeCoach: nonNativeCoachSchema.optional(),
});

export const chatMessageSchema = z.object({
  id: z.string().min(1).max(128),
  role: z.enum(['interviewer', 'candidate']),
  content: z.string().min(1).max(20000),
  timestamp: z.number(),
  stageId: z.string().max(80).optional(),
  stageType: interviewTypeSchema.optional(),
  stageIndex: z.number().int().min(0).max(20).optional(),
  stageTotal: z.number().int().min(1).max(20).optional(),
  languageAlert: z
    .object({
      detectedLanguage: z.string().max(64),
      usedOffTargetLanguage: z.boolean(),
      needsRescue: z.boolean(),
      reason: z.enum([
        'off_target_language',
        'mixed_language',
        'did_not_understand',
        'stuck_expression',
      ]),
    })
    .optional(),
});

export const chatRequestSchema = z.object({
  providerConfig: providerConfigSchema,
  interviewConfig: interviewConfigSchema,
  messages: z.array(chatMessageSchema).max(60),
  currentRound: z.number().int().min(1).max(25).optional(),
  activeStageIndex: z.number().int().min(0).max(15).optional(),
});

export const hintRequestSchema = z.object({
  providerConfig: providerConfigSchema,
  interviewConfig: interviewConfigSchema,
  messages: z.array(chatMessageSchema).max(60),
  activeStageIndex: z.number().int().min(0).max(15).optional(),
});

export const evaluateRequestSchema = z.object({
  providerConfig: providerConfigSchema,
  interviewConfig: interviewConfigSchema,
  messages: z
    .array(chatMessageSchema)
    .min(1, 'At least one exchange is required to generate an evaluation report')
    .max(80),
});

export const languageCoachRequestSchema = z.object({
  providerConfig: providerConfigSchema,
  interviewConfig: interviewConfigSchema,
  interviewerQuestion: z.string().trim().max(10000).default(''),
  candidateAnswer: z.string().trim().min(1, 'Candidate answer is required').max(15000),
});

export const expressHelperRequestSchema = z.object({
  providerConfig: providerConfigSchema,
  interviewConfig: interviewConfigSchema,
  roughIdea: z.string().trim().min(1, 'Please enter what you want to express').max(3000),
  lastQuestion: z.string().trim().max(6000).optional(),
});

export const translateRequestSchema = z.object({
  providerConfig: providerConfigSchema,
  text: z.string().trim().min(1, 'Text to translate is required').max(10000),
  sourceLanguage: interviewLanguageSchema,
  targetLanguage: interviewLanguageSchema,
});

export const voiceTtsRequestSchema = z.object({
  engine: z.enum(['cloud', 'gemini']).optional(),
  text: z.string().trim().min(1).max(4096),
  voice: z.string().trim().min(1).max(64).optional(),
  model: z.string().trim().min(1).max(120).optional(),
  speed: z.number().min(0.25).max(4).optional(),
  stream: z.boolean().optional(),
  geminiBaseUrl: z.string().trim().max(400).optional(),
  geminiApiKey: z.string().trim().max(500).optional(),
  cloudBaseUrl: z.string().trim().max(400).optional(),
  cloudApiKey: z.string().trim().max(500).optional(),
  fallbackProviderApiKey: z.string().trim().max(500).optional(),
});
