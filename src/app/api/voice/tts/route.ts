import { NextResponse } from 'next/server';
import {
  ProviderConfigurationError,
  resolveVoiceCloudConfig,
} from '@/lib/llm/resolve-config';
import { voiceTtsRequestSchema } from '@/lib/llm/validation';

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as unknown;
    const parsed = voiceTtsRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid TTS request payload' },
        { status: 400 }
      );
    }

    const { text, voice, model, speed, cloudBaseUrl, cloudApiKey, fallbackProviderApiKey } =
      parsed.data;

    const resolved = resolveVoiceCloudConfig({
      cloudBaseUrl,
      cloudApiKey,
      fallbackProviderApiKey,
    });

    const response = await fetch(`${resolved.baseUrl}/audio/speech`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${resolved.apiKey}`,
      },
      body: JSON.stringify({
        model: model || 'gpt-4o-mini-tts',
        voice: voice || 'alloy',
        input: text,
        response_format: 'mp3',
        speed: speed ?? 1,
      }),
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(45000)]),
    });

    if (!response.ok || !response.body) {
      const detail = await response.text().catch(() => '');
      return NextResponse.json(
        {
          error: `Cloud TTS request failed (HTTP ${response.status})${detail ? `: ${detail.slice(0, 180)}` : ''}`,
        },
        { status: response.status || 502 }
      );
    }

    return new Response(response.body, {
      status: 200,
      headers: {
        'Content-Type': 'audio/mpeg',
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    if (err instanceof ProviderConfigurationError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    const message = err instanceof Error ? err.message : 'Cloud TTS synthesis failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
