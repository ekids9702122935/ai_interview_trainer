import type { ResolvedProviderConfig } from '@/lib/llm/resolve-config';
import {
  buildFastGeminiThinkingConfig,
  isThinkingConfigRejectedError,
  isThinkingConfigSuppressed,
  markThinkingConfigUnsupported,
} from '@/lib/llm/thinking';
import {
  extractAnthropicDelta,
  extractGeminiDelta,
  extractOpenAiDelta,
  parseSseBuffer,
  type SseDeltaResult,
} from '@/lib/llm/sse-parser';

export interface LlmConversationMessage {
  role: 'interviewer' | 'candidate';
  content: string;
}

export interface StreamCompletionParams {
  config: ResolvedProviderConfig;
  systemPrompt: string;
  messages: LlmConversationMessage[];
  temperature?: number;
  fastMode?: boolean;
  signal?: AbortSignal;
}

export interface GenerateCompletionParams extends StreamCompletionParams {
  jsonMode?: boolean;
  maxTokens?: number;
}

export class UpstreamLlmError extends Error {
  status: number;

  constructor(message: string, status = 502) {
    super(message);
    this.name = 'UpstreamLlmError';
    this.status = status;
  }
}

const DEFAULT_TRIGGER_CONTENT =
  'Please start the mock interview now with a brief greeting and your first question.';

function normalizeAlternatingMessages(
  messages: LlmConversationMessage[],
  modelRoleName: 'assistant' | 'model'
): Array<{ role: 'user' | 'assistant' | 'model'; content: string }> {
  const mapped: Array<{ role: 'user' | 'assistant' | 'model'; content: string }> = messages.map(
    (msg) => ({
      role: msg.role === 'candidate' ? 'user' : modelRoleName,
      content: msg.content.trim(),
    })
  );

  const filtered = mapped.filter((msg) => msg.content.length > 0);
  if (filtered.length === 0 || filtered[0].role !== 'user') {
    filtered.unshift({ role: 'user', content: DEFAULT_TRIGGER_CONTENT });
  }

  const merged: Array<{ role: 'user' | 'assistant' | 'model'; content: string }> = [];
  for (const item of filtered) {
    const prev = merged[merged.length - 1];
    if (prev && prev.role === item.role) {
      prev.content = `${prev.content}\n\n${item.content}`;
    } else {
      merged.push({ ...item });
    }
  }
  return merged;
}

async function extractErrorDetail(response: Response): Promise<string> {
  const statusPrefix = `Upstream provider returned HTTP ${response.status}`;
  try {
    const raw = await response.text();
    if (!raw.trim()) return statusPrefix;

    try {
      const json = JSON.parse(raw) as {
        error?: { message?: string } | string;
        message?: string;
      };
      if (typeof json.error === 'string' && json.error.trim()) {
        return `${statusPrefix}: ${json.error.trim().slice(0, 260)}`;
      }
      if (
        json.error &&
        typeof json.error === 'object' &&
        typeof json.error.message === 'string' &&
        json.error.message.trim()
      ) {
        return `${statusPrefix}: ${json.error.message.trim().slice(0, 260)}`;
      }
      if (typeof json.message === 'string' && json.message.trim()) {
        return `${statusPrefix}: ${json.message.trim().slice(0, 260)}`;
      }
    } catch {
      return `${statusPrefix}: ${raw.trim().slice(0, 260)}`;
    }
  } catch {
    return statusPrefix;
  }

  return statusPrefix;
}

function buildSseTextStream(
  body: ReadableStream<Uint8Array>,
  extractor: (dataPayload: string) => SseDeltaResult
): ReadableStream<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  return new ReadableStream<string>({
    async pull(controller) {
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) {
            const tail = buffer.trim();
            if (tail) {
              const { events } = parseSseBuffer(`${tail}\n\n`);
              for (const eventData of events) {
                const parsed = extractor(eventData);
                if (parsed.text) controller.enqueue(parsed.text);
              }
            }
            controller.close();
            return;
          }

          buffer += decoder.decode(value, { stream: true });
          const { events, remainder } = parseSseBuffer(buffer);
          buffer = remainder;

          let emitted = false;
          for (const eventData of events) {
            const parsed = extractor(eventData);
            if (parsed.text) {
              controller.enqueue(parsed.text);
              emitted = true;
            }
            if (parsed.done) {
              controller.close();
              await reader.cancel();
              return;
            }
          }

          if (emitted) {
            return;
          }
        }
      } catch (err) {
        controller.error(err);
      }
    },
    async cancel() {
      await reader.cancel();
    },
  });
}

function buildTimeoutSignal(externalSignal?: AbortSignal, timeoutMs = 60000): AbortSignal {
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  if (!externalSignal) return timeoutSignal;
  return AbortSignal.any([externalSignal, timeoutSignal]);
}

export async function streamChatCompletion({
  config,
  systemPrompt,
  messages,
  temperature = 0.7,
  fastMode = true,
  signal,
}: StreamCompletionParams): Promise<ReadableStream<string>> {
  const combinedSignal = buildTimeoutSignal(signal, 65000);

  if (config.provider === 'gemini') {
    const endpoint = `${config.baseUrl}/models/${encodeURIComponent(config.model)}:streamGenerateContent?alt=sse`;
    const normalized = normalizeAlternatingMessages(messages, 'model');
    const cacheKey = `${config.baseUrl}|${config.model}`;
    const thinkingConfig =
      fastMode && !isThinkingConfigSuppressed(cacheKey)
        ? buildFastGeminiThinkingConfig(config.model)
        : undefined;

    const sendGeminiStream = (withThinking: boolean) =>
      fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': config.apiKey,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: normalized.map((msg) => ({
            role: msg.role === 'model' ? 'model' : 'user',
            parts: [{ text: msg.content }],
          })),
          generationConfig: {
            temperature,
            maxOutputTokens: 512,
            ...(withThinking && thinkingConfig ? { thinkingConfig } : {}),
          },
        }),
        signal: combinedSignal,
      });

    let response = await sendGeminiStream(Boolean(thinkingConfig));
    if (!response.ok && thinkingConfig) {
      const clonedText = await response.clone().text().catch(() => '');
      if (isThinkingConfigRejectedError(response.status, clonedText)) {
        markThinkingConfigUnsupported(cacheKey);
        response = await sendGeminiStream(false);
      }
    }

    if (!response.ok || !response.body) {
      throw new UpstreamLlmError(await extractErrorDetail(response), response.status || 502);
    }
    return buildSseTextStream(response.body, extractGeminiDelta);
  }

  if (config.provider === 'anthropic') {
    const endpoint = `${config.baseUrl}/messages`;
    const normalized = normalizeAlternatingMessages(messages, 'assistant');
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': config.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: config.model,
        system: systemPrompt,
        max_tokens: 2048,
        temperature,
        stream: true,
        messages: normalized.map((msg) => ({
          role: msg.role === 'assistant' ? 'assistant' : 'user',
          content: msg.content,
        })),
      }),
      signal: combinedSignal,
    });

    if (!response.ok || !response.body) {
      throw new UpstreamLlmError(await extractErrorDetail(response), response.status || 502);
    }
    return buildSseTextStream(response.body, extractAnthropicDelta);
  }

  const endpoint = `${config.baseUrl}/chat/completions`;
  const openAiMessages = [
    { role: 'system', content: systemPrompt },
    ...(messages.length > 0
      ? messages.map((msg) => ({
          role: msg.role === 'interviewer' ? 'assistant' : 'user',
          content: msg.content,
        }))
      : [{ role: 'user', content: DEFAULT_TRIGGER_CONTENT }]),
  ];

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify({
      model: config.model,
      messages: openAiMessages,
      temperature,
      stream: true,
    }),
    signal: combinedSignal,
  });

  if (!response.ok || !response.body) {
    throw new UpstreamLlmError(await extractErrorDetail(response), response.status || 502);
  }
  return buildSseTextStream(response.body, extractOpenAiDelta);
}

export async function generateCompletion({
  config,
  systemPrompt,
  messages,
  temperature = 0.3,
  jsonMode = false,
  maxTokens = 2400,
  fastMode,
  signal,
}: GenerateCompletionParams): Promise<string> {
  const combinedSignal = buildTimeoutSignal(signal, 65000);
  const useFastThinking = fastMode ?? maxTokens <= 1800;

  if (config.provider === 'gemini') {
    const endpoint = `${config.baseUrl}/models/${encodeURIComponent(config.model)}:generateContent`;
    const normalized = normalizeAlternatingMessages(messages, 'model');
    const cacheKey = `${config.baseUrl}|${config.model}`;
    const thinkingConfig =
      useFastThinking && !isThinkingConfigSuppressed(cacheKey)
        ? buildFastGeminiThinkingConfig(config.model)
        : undefined;

    const sendGeminiGenerate = (withThinking: boolean) =>
      fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': config.apiKey,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: normalized.map((msg) => ({
            role: msg.role === 'model' ? 'model' : 'user',
            parts: [{ text: msg.content }],
          })),
          generationConfig: {
            temperature,
            maxOutputTokens: maxTokens,
            ...(jsonMode ? { responseMimeType: 'application/json' } : {}),
            ...(withThinking && thinkingConfig ? { thinkingConfig } : {}),
          },
        }),
        signal: combinedSignal,
      });

    let response = await sendGeminiGenerate(Boolean(thinkingConfig));
    if (!response.ok && thinkingConfig) {
      const clonedText = await response.clone().text().catch(() => '');
      if (isThinkingConfigRejectedError(response.status, clonedText)) {
        markThinkingConfigUnsupported(cacheKey);
        response = await sendGeminiGenerate(false);
      }
    }

    if (!response.ok) {
      throw new UpstreamLlmError(await extractErrorDetail(response), response.status || 502);
    }

    const data = (await response.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string; thought?: boolean }> };
        finishReason?: string;
      }>;
    };
    const candidate = data.candidates?.[0];
    const text =
      candidate?.content?.parts
        ?.filter((part) => !part.thought && typeof part.text === 'string')
        .map((part) => part.text ?? '')
        .join('')
        .trim() ?? '';

    if (!text) {
      if (candidate?.finishReason === 'MAX_TOKENS') {
        throw new UpstreamLlmError(
          'Gemini hit maxOutputTokens before producing visible text (likely consumed by reasoning tokens).',
          502
        );
      }
      throw new UpstreamLlmError('Gemini returned an empty response.', 502);
    }
    return text;
  }

  if (config.provider === 'anthropic') {
    const endpoint = `${config.baseUrl}/messages`;
    const normalized = normalizeAlternatingMessages(messages, 'assistant');
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': config.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: config.model,
        system: systemPrompt,
        max_tokens: maxTokens,
        temperature,
        messages: normalized.map((msg) => ({
          role: msg.role === 'assistant' ? 'assistant' : 'user',
          content: msg.content,
        })),
      }),
      signal: combinedSignal,
    });

    if (!response.ok) {
      throw new UpstreamLlmError(await extractErrorDetail(response), response.status || 502);
    }

    const data = (await response.json()) as {
      content?: Array<{ type?: string; text?: string }>;
    };
    const text =
      data.content
        ?.filter((block) => block.type === 'text' && typeof block.text === 'string')
        .map((block) => block.text ?? '')
        .join('')
        .trim() ?? '';

    if (!text) {
      throw new UpstreamLlmError('Anthropic Claude returned an empty response.', 502);
    }
    return text;
  }

  const endpoint = `${config.baseUrl}/chat/completions`;
  const openAiMessages = [
    { role: 'system', content: systemPrompt },
    ...(messages.length > 0
      ? messages.map((msg) => ({
          role: msg.role === 'interviewer' ? 'assistant' : 'user',
          content: msg.content,
        }))
      : [{ role: 'user', content: DEFAULT_TRIGGER_CONTENT }]),
  ];

  const payload: Record<string, unknown> = {
    model: config.model,
    messages: openAiMessages,
    temperature,
    max_tokens: maxTokens,
  };

  if (jsonMode && config.provider === 'openai') {
    payload.response_format = { type: 'json_object' };
  }

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify(payload),
    signal: combinedSignal,
  });

  if (!response.ok) {
    throw new UpstreamLlmError(await extractErrorDetail(response), response.status || 502);
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string | null } }>;
  };
  const text = data.choices?.[0]?.message?.content?.trim() ?? '';
  if (!text) {
    throw new UpstreamLlmError('Upstream model returned an empty response.', 502);
  }
  return text;
}
