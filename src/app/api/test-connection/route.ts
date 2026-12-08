import { NextResponse } from 'next/server';
import { generateCompletion, UpstreamLlmError } from '@/lib/llm/client';
import {
  ProviderConfigurationError,
  resolveRuntimeProviderConfig,
} from '@/lib/llm/resolve-config';
import { providerConfigSchema } from '@/lib/llm/validation';

export async function POST(request: Request) {
  const start = Date.now();
  try {
    const body = (await request.json()) as { providerConfig?: unknown };
    const parsed = providerConfigSchema.safeParse(body?.providerConfig ?? body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid model configuration' },
        { status: 400 }
      );
    }

    const resolved = resolveRuntimeProviderConfig(parsed.data);
    const reply = await generateCompletion({
      config: resolved,
      systemPrompt: 'You are a connectivity test assistant. Reply briefly.',
      messages: [{ role: 'candidate', content: 'Reply with OK.' }],
      temperature: 0,
      maxTokens: 512,
      signal: request.signal,
    });

    return NextResponse.json({
      ok: true,
      latencyMs: Date.now() - start,
      replyPreview: reply.slice(0, 60),
    });
  } catch (err) {
    if (err instanceof ProviderConfigurationError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status });
    }
    if (err instanceof UpstreamLlmError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status });
    }
    const message =
      err instanceof Error ? err.message : 'Connection test failed. Check network and settings.';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
