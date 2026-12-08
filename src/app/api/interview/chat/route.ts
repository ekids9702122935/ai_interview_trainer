import { streamChatCompletion, UpstreamLlmError } from '@/lib/llm/client';
import {
  ProviderConfigurationError,
  resolveRuntimeProviderConfig,
} from '@/lib/llm/resolve-config';
import { chatRequestSchema } from '@/lib/llm/validation';
import {
  buildInterviewerSystemPrompt,
  buildOpeningTrigger,
} from '@/lib/prompts/interview';

function jsonError(message: string, status: number): Response {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as unknown;
    const parsed = chatRequestSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message ?? 'Invalid request payload', 400);
    }

    const { providerConfig, interviewConfig, messages, currentRound } = parsed.data;
    const resolved = resolveRuntimeProviderConfig(providerConfig);

    const candidateCount = messages.filter((msg) => msg.role === 'candidate').length;
    const round = currentRound ?? candidateCount + 1;

    const systemPrompt = buildInterviewerSystemPrompt(interviewConfig, round);
    const llmMessages =
      messages.length > 0
        ? messages.map((msg) => ({ role: msg.role, content: msg.content }))
        : [
            {
              role: 'candidate' as const,
              content: buildOpeningTrigger(interviewConfig.language),
            },
          ];

    const textStream = await streamChatCompletion({
      config: resolved,
      systemPrompt,
      messages: llmMessages,
      temperature: 0.7,
      signal: request.signal,
    });

    const encoder = new TextEncoder();
    const reader = textStream.getReader();

    const sseStream = new ReadableStream<Uint8Array>({
      async start(controller) {
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) {
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'done' })}\n\n`));
              controller.close();
              return;
            }
            if (value) {
              controller.enqueue(
                encoder.encode(`data: ${JSON.stringify({ type: 'delta', text: value })}\n\n`)
              );
            }
          }
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Streaming response interrupted';
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify({ type: 'error', error: message })}\n\n`)
          );
          controller.close();
        }
      },
      async cancel() {
        await reader.cancel();
      },
    });

    return new Response(sseStream, {
      status: 200,
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
      },
    });
  } catch (err) {
    if (err instanceof ProviderConfigurationError) {
      return jsonError(err.message, err.status);
    }
    if (err instanceof UpstreamLlmError) {
      return jsonError(err.message, err.status);
    }
    const message = err instanceof Error ? err.message : 'Interview chat request failed';
    return jsonError(message, 500);
  }
}
