import { NextResponse } from 'next/server';
import { generateCompletion, UpstreamLlmError } from '@/lib/llm/client';
import {
  ProviderConfigurationError,
  resolveRuntimeProviderConfig,
} from '@/lib/llm/resolve-config';
import { expressHelperRequestSchema } from '@/lib/llm/validation';
import {
  buildExpressHelperPrompt,
  parseExpressHelperResponse,
} from '@/lib/prompts/interview';

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as unknown;
    const parsed = expressHelperRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid express helper request' },
        { status: 400 }
      );
    }

    const { providerConfig, interviewConfig, roughIdea, lastQuestion } = parsed.data;
    const resolved = resolveRuntimeProviderConfig(providerConfig);

    const raw = await generateCompletion({
      config: resolved,
      systemPrompt:
        'You are a bilingual live interview phrasing assistant. Return strictly valid JSON matching the requested schema.',
      messages: [
        {
          role: 'candidate',
          content: buildExpressHelperPrompt(interviewConfig, roughIdea, lastQuestion),
        },
      ],
      temperature: 0.4,
      jsonMode: true,
      maxTokens: 1000,
      signal: request.signal,
    });

    const result = parseExpressHelperResponse(raw);
    return NextResponse.json({ result });
  } catch (err) {
    if (err instanceof ProviderConfigurationError || err instanceof UpstreamLlmError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    const message =
      err instanceof Error ? err.message : 'Failed to generate phrasing suggestions';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
