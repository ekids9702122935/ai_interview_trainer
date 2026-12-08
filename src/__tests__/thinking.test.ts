import { describe, expect, it } from 'vitest';
import {
  buildFastGeminiThinkingConfig,
  isThinkingConfigRejectedError,
  isThinkingConfigSuppressed,
  markThinkingConfigUnsupported,
} from '@/lib/llm/thinking';

describe('Gemini fast thinkingConfig helper', () => {
  it('uses thinkingLevel MINIMAL for Gemini 3.x models', () => {
    expect(buildFastGeminiThinkingConfig('gemini-3.5-flash')).toEqual({
      thinkingLevel: 'MINIMAL',
    });
    expect(buildFastGeminiThinkingConfig('gemini-3.5-flash-lite')).toEqual({
      thinkingLevel: 'MINIMAL',
    });
  });

  it('disables hidden thinking budget for Gemini 2.5 and flash-latest models', () => {
    expect(buildFastGeminiThinkingConfig('gemini-2.5-flash')).toEqual({
      thinkingBudget: 0,
    });
    expect(buildFastGeminiThinkingConfig('gemini-flash-latest')).toEqual({
      thinkingBudget: 0,
    });
    expect(buildFastGeminiThinkingConfig('gemini-2.5-flash-lite')).toEqual({
      thinkingBudget: 0,
    });
  });

  it('skips thinkingConfig on TTS, embedding, and Gemini 1.x/2.0 models', () => {
    expect(buildFastGeminiThinkingConfig('gemini-2.5-flash-preview-tts')).toBeUndefined();
    expect(buildFastGeminiThinkingConfig('gemini-2.0-flash')).toBeUndefined();
    expect(buildFastGeminiThinkingConfig('gemini-1.5-pro')).toBeUndefined();
  });

  it('detects upstream 400 thinking-config rejection and tracks suppression cache', () => {
    expect(
      isThinkingConfigRejectedError(400, 'Invalid JSON payload: Unknown name "thinkingLevel"')
    ).toBe(true);
    expect(isThinkingConfigRejectedError(500, 'thinking error')).toBe(false);

    const key = 'https://proxy.example.com/v1beta|gemini-3.5-flash';
    expect(isThinkingConfigSuppressed(key)).toBe(false);
    markThinkingConfigUnsupported(key);
    expect(isThinkingConfigSuppressed(key)).toBe(true);
  });
});
