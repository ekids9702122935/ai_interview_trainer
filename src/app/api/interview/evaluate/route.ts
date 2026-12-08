import { NextResponse } from 'next/server';
import { generateCompletion, UpstreamLlmError } from '@/lib/llm/client';
import {
  ProviderConfigurationError,
  resolveRuntimeProviderConfig,
} from '@/lib/llm/resolve-config';
import { evaluateRequestSchema } from '@/lib/llm/validation';
import {
  buildEvaluationPrompt,
  parseEvaluationResponse,
} from '@/lib/prompts/interview';

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as unknown;
    const parsed = evaluateRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid evaluation request' },
        { status: 400 }
      );
    }

    const { providerConfig, interviewConfig, messages } = parsed.data;
    const resolved = resolveRuntimeProviderConfig(providerConfig);

    const raw = await generateCompletion({
      config: resolved,
      systemPrompt:
        'You are a rigorous hiring committee evaluator. Return only valid structured JSON matching the requested schema.',
      messages: [{ role: 'candidate', content: buildEvaluationPrompt(interviewConfig, messages) }],
      temperature: 0.2,
      jsonMode: true,
      maxTokens: 3200,
      signal: request.signal,
    });

    const report = parseEvaluationResponse(raw);
    return NextResponse.json({ report });
  } catch (err) {
    if (err instanceof ProviderConfigurationError || err instanceof UpstreamLlmError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    const message =
      err instanceof Error ? err.message : 'Failed to generate interview evaluation report';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
