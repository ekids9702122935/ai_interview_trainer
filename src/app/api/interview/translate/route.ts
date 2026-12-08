import { NextResponse } from 'next/server';
import { generateCompletion, UpstreamLlmError } from '@/lib/llm/client';
import {
  ProviderConfigurationError,
  resolveRuntimeProviderConfig,
} from '@/lib/llm/resolve-config';
import { translateRequestSchema } from '@/lib/llm/validation';
import {
  buildTranslatePrompt,
  parseTranslateResponse,
} from '@/lib/prompts/interview';

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as unknown;
    const parsed = translateRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid translation request' },
        { status: 400 }
      );
    }

    const { providerConfig, text, sourceLanguage, targetLanguage } = parsed.data;
    const resolved = resolveRuntimeProviderConfig(providerConfig);

    const raw = await generateCompletion({
      config: resolved,
      systemPrompt:
        'You are an accurate technical interview translator. Return strictly valid JSON matching the requested schema.',
      messages: [
        {
          role: 'candidate',
          content: buildTranslatePrompt(text, sourceLanguage, targetLanguage),
        },
      ],
      temperature: 0.2,
      jsonMode: true,
      maxTokens: 2048,
      signal: request.signal,
    });

    const result = parseTranslateResponse(raw);
    return NextResponse.json({ result });
  } catch (err) {
    if (err instanceof ProviderConfigurationError || err instanceof UpstreamLlmError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    const message = err instanceof Error ? err.message : 'Failed to translate message';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
