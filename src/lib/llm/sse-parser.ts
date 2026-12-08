export interface SseDeltaResult {
  text?: string;
  done?: boolean;
}

export function parseSseBuffer(buffer: string): { events: string[]; remainder: string } {
  const normalized = buffer.replace(/\r\n/g, '\n');
  const blocks = normalized.split('\n\n');
  const remainder = blocks.pop() ?? '';

  const events: string[] = [];
  for (const block of blocks) {
    if (!block.trim()) continue;
    const dataLines: string[] = [];
    for (const line of block.split('\n')) {
      if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trimStart());
      }
    }
    if (dataLines.length > 0) {
      events.push(dataLines.join('\n'));
    }
  }

  return { events, remainder };
}

export function extractOpenAiDelta(dataPayload: string): SseDeltaResult {
  const trimmed = dataPayload.trim();
  if (!trimmed) return {};
  if (trimmed === '[DONE]') return { done: true };

  try {
    const parsed = JSON.parse(trimmed) as {
      choices?: Array<{
        delta?: { content?: string | null };
        finish_reason?: string | null;
      }>;
    };
    const choice = parsed.choices?.[0];
    const text = choice?.delta?.content;
    if (typeof text === 'string' && text.length > 0) {
      return { text };
    }
    if (choice?.finish_reason) {
      return { done: true };
    }
  } catch {
    // Ignore malformed or partial JSON keepalive events
  }

  return {};
}

export function extractGeminiDelta(dataPayload: string): SseDeltaResult {
  const trimmed = dataPayload.trim();
  if (!trimmed) return {};
  if (trimmed === '[DONE]') return { done: true };

  try {
    const parsed = JSON.parse(trimmed) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string; thought?: boolean }> };
        finishReason?: string;
      }>;
    };
    const candidate = parsed.candidates?.[0];
    const parts = candidate?.content?.parts;
    const isFinished =
      Boolean(candidate?.finishReason) &&
      candidate?.finishReason !== 'FINISH_REASON_UNSPECIFIED';
    if (Array.isArray(parts)) {
      const text = parts
        .filter((part) => !part.thought && typeof part.text === 'string')
        .map((part) => part.text ?? '')
        .join('');
      if (text.length > 0) {
        return isFinished ? { text, done: true } : { text };
      }
    }
    if (isFinished) {
      return { done: true };
    }
  } catch {
    // Ignore malformed JSON keepalive frames
  }

  return {};
}

export function extractAnthropicDelta(dataPayload: string): SseDeltaResult {
  const trimmed = dataPayload.trim();
  if (!trimmed) return {};
  if (trimmed === '[DONE]') return { done: true };

  try {
    const parsed = JSON.parse(trimmed) as {
      type?: string;
      delta?: { type?: string; text?: string };
    };
    if (parsed.type === 'content_block_delta' && typeof parsed.delta?.text === 'string') {
      return { text: parsed.delta.text };
    }
    if (parsed.type === 'message_stop') {
      return { done: true };
    }
  } catch {
    // Ignore non-JSON or unrelated Anthropic SSE events
  }

  return {};
}
