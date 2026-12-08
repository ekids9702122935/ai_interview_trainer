export type GeminiThinkingConfig =
  | { thinkingBudget: number }
  | { thinkingLevel: 'MINIMAL' | 'LOW' };

const unsupportedThinkingKeys = new Set<string>();

/**
 * Returns the fastest valid `thinkingConfig` for modern Gemini models so interactive
 * interview turns and real-time voice transcription avoid multi-second hidden reasoning stalls.
 */
export function buildFastGeminiThinkingConfig(
  model: string
): GeminiThinkingConfig | undefined {
  const lower = model.trim().toLowerCase();
  if (!lower) return undefined;

  if (
    lower.includes('tts') ||
    lower.includes('embedding') ||
    lower.includes('gemini-1.0') ||
    lower.includes('gemini-1.5') ||
    lower.includes('gemini-2.0')
  ) {
    return undefined;
  }

  if (lower.includes('gemini-3')) {
    return { thinkingLevel: 'MINIMAL' };
  }

  if (
    lower.includes('gemini-2.5') ||
    lower.includes('flash-latest') ||
    lower.includes('flash-lite')
  ) {
    return { thinkingBudget: 0 };
  }

  return undefined;
}

export function isThinkingConfigRejectedError(
  status: number,
  bodyText: string
): boolean {
  return status === 400 && /thinking/i.test(bodyText);
}

export function isThinkingConfigSuppressed(cacheKey: string): boolean {
  return unsupportedThinkingKeys.has(cacheKey);
}

export function markThinkingConfigUnsupported(cacheKey: string): void {
  unsupportedThinkingKeys.add(cacheKey);
}
