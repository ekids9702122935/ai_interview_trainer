import { NextResponse } from 'next/server';
import { generateCompletion, UpstreamLlmError } from '@/lib/llm/client';
import {
  ProviderConfigurationError,
  resolveRuntimeProviderConfig,
} from '@/lib/llm/resolve-config';
import { hintRequestSchema } from '@/lib/llm/validation';
import { buildHintPrompt } from '@/lib/prompts/interview';

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as unknown;
    const parsed = hintRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid hint request' },
        { status: 400 }
      );
    }

    const { providerConfig, interviewConfig, messages, activeStageIndex = 0 } = parsed.data;
    const resolved = resolveRuntimeProviderConfig(providerConfig);

    const hint = await generateCompletion({
      config: resolved,
      systemPrompt:
        'You are a concise interview coach. Provide only brief answering angles, never a full script.',
      messages: [
        {
          role: 'candidate',
          content: buildHintPrompt(interviewConfig, messages, activeStageIndex),
        },
      ],
      temperature: 0.5,
      maxTokens: 1500,
      signal: request.signal,
    });

    return NextResponse.json({ hint });
  } catch (err) {
    if (err instanceof ProviderConfigurationError || err instanceof UpstreamLlmError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    const message = err instanceof Error ? err.message : 'Failed to generate answer hint';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
