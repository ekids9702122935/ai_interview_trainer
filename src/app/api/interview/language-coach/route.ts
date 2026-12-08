import { NextResponse } from 'next/server';
import { generateCompletion, UpstreamLlmError } from '@/lib/llm/client';
import {
  ProviderConfigurationError,
  resolveRuntimeProviderConfig,
} from '@/lib/llm/resolve-config';
import { languageCoachRequestSchema } from '@/lib/llm/validation';
import {
  buildLanguageCoachPrompt,
  parseLanguageCoachResponse,
} from '@/lib/prompts/interview';

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as unknown;
    const parsed = languageCoachRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid language coaching request' },
        { status: 400 }
      );
    }

    const { providerConfig, interviewConfig, interviewerQuestion, candidateAnswer } =
      parsed.data;
    const resolved = resolveRuntimeProviderConfig(providerConfig);

    const raw = await generateCompletion({
      config: resolved,
      systemPrompt:
        'You are a precise spoken interview communication coach. Return strictly valid JSON matching the requested schema.',
      messages: [
        {
          role: 'candidate',
          content: buildLanguageCoachPrompt(
            interviewConfig,
            interviewerQuestion,
            candidateAnswer
          ),
        },
      ],
      temperature: 0.25,
      jsonMode: true,
      maxTokens: 2400,
      signal: request.signal,
    });

    const feedback = parseLanguageCoachResponse(raw);
    return NextResponse.json({ feedback });
  } catch (err) {
    if (err instanceof ProviderConfigurationError || err instanceof UpstreamLlmError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    const message =
      err instanceof Error ? err.message : 'Failed to generate language feedback';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
