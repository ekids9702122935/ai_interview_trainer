import { describe, expect, it } from 'vitest';
import {
  extractAnthropicDelta,
  extractGeminiDelta,
  extractOpenAiDelta,
  parseSseBuffer,
} from '@/lib/llm/sse-parser';

describe('parseSseBuffer', () => {
  it('parses split chunks and CRLF line endings cleanly', () => {
    const first = parseSseBuffer('data: {"a":1}\r\n\r\ndata: {"b"');
    expect(first.events).toEqual(['{"a":1}']);
    expect(first.remainder).toBe('data: {"b"');

    const second = parseSseBuffer(`${first.remainder}:2}\n\n`);
    expect(second.events).toEqual(['{"b":2}']);
    expect(second.remainder).toBe('');
  });
});

describe('provider SSE extractors', () => {
  it('extracts OpenAI / OpenAI-compatible deltas and [DONE]', () => {
    expect(
      extractOpenAiDelta('{"choices":[{"delta":{"content":"Hello"}}]}')
    ).toEqual({ text: 'Hello' });
    expect(extractOpenAiDelta('[DONE]')).toEqual({ done: true });
    expect(extractOpenAiDelta('not-json')).toEqual({});
  });

  it('extracts Gemini SSE candidate parts and skips thought parts', () => {
    expect(
      extractGeminiDelta(
        '{"candidates":[{"content":{"parts":[{"text":"internal reasoning","thought":true},{"text":"Describe your "},{"text":"architecture"}]}}]}'
      )
    ).toEqual({ text: 'Describe your architecture' });
    expect(
      extractGeminiDelta(
        '{"candidates":[{"content":{"parts":[{"text":"only thought","thought":true}]}},{"finishReason":"STOP"}]}'
      )
    ).toEqual({});
    expect(
      extractGeminiDelta('{"candidates":[{"finishReason":"STOP"}]}')
    ).toEqual({ done: true });
  });

  it('extracts Anthropic content_block_delta and message_stop', () => {
    expect(
      extractAnthropicDelta(
        '{"type":"content_block_delta","delta":{"type":"text_delta","text":"Could you elaborate?"}}'
      )
    ).toEqual({ text: 'Could you elaborate?' });
    expect(extractAnthropicDelta('{"type":"message_stop"}')).toEqual({
      done: true,
    });
  });
});
