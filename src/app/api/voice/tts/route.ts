import { NextResponse } from 'next/server';
import {
  ProviderConfigurationError,
  resolveGeminiTtsConfig,
  resolveVoiceCloudConfig,
} from '@/lib/llm/resolve-config';
import { voiceTtsRequestSchema } from '@/lib/llm/validation';
import { isRawPcmMimeType, trimPcmSilence, wrapPcmAsWav } from '@/lib/voice/audio-utils';

export const runtime = 'nodejs';

interface GeminiInlinePart {
  inlineData?: {
    mimeType?: string;
    data?: string;
  };
}

interface GeminiGenerateContentResponse {
  candidates?: Array<{
    content?: {
      parts?: GeminiInlinePart[];
    };
  }>;
  error?: {
    message?: string;
  };
}

export async function POST(req: Request) {
  try {
    const rawBody = await req.json();
    const parsed = voiceTtsRequestSchema.safeParse(rawBody);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid voice synthesis payload.' },
        { status: 400 }
      );
    }

    const engine = parsed.data.engine ?? 'cloud';

    if (engine === 'gemini') {
      const resolved = resolveGeminiTtsConfig({
        geminiBaseUrl: parsed.data.geminiBaseUrl,
        geminiApiKey: parsed.data.geminiApiKey,
        fallbackProviderApiKey: parsed.data.fallbackProviderApiKey,
      });

      const model = parsed.data.model || 'gemini-2.5-flash-preview-tts';
      const voiceName = parsed.data.voice || 'Kore';

      const response = await fetch(
        `${resolved.baseUrl}/models/${encodeURIComponent(model)}:generateContent`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': resolved.apiKey,
          },
          body: JSON.stringify({
            contents: [
              {
                role: 'user',
                parts: [{ text: parsed.data.text }],
              },
            ],
            generationConfig: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: {
                    voiceName,
                  },
                },
              },
            },
          }),
          signal: AbortSignal.timeout(45000),
        }
      );

      if (!response.ok) {
        const text = await response.text().catch(() => '');
        return NextResponse.json(
          { error: `Gemini Neural Voice request failed (${response.status}): ${text.slice(0, 260)}` },
          { status: response.status >= 400 && response.status < 600 ? response.status : 502 }
        );
      }

      const payload = (await response.json()) as GeminiGenerateContentResponse;
      const parts = payload.candidates?.[0]?.content?.parts ?? [];
      const audioPart = parts.find((part) => Boolean(part.inlineData?.data));

      if (!audioPart?.inlineData?.data) {
        return NextResponse.json(
          { error: payload.error?.message || 'Gemini Neural Voice returned no audio data.' },
          { status: 502 }
        );
      }

      const rawBytes = new Uint8Array(Buffer.from(audioPart.inlineData.data, 'base64'));
      const sourceMime = audioPart.inlineData.mimeType || 'audio/L16;codec=pcm;rate=24000';

      if (isRawPcmMimeType(sourceMime)) {
        const trimmedPcm = trimPcmSilence(rawBytes, sourceMime);
        const wavBytes = wrapPcmAsWav(trimmedPcm, sourceMime);
        return new Response(Buffer.from(wavBytes), {
          status: 200,
          headers: {
            'Content-Type': 'audio/wav',
            'Cache-Control': 'no-store',
          },
        });
      }

      return new Response(Buffer.from(rawBytes), {
        status: 200,
        headers: {
          'Content-Type': sourceMime,
          'Cache-Control': 'no-store',
        },
      });
    }

    const resolved = resolveVoiceCloudConfig({
      cloudBaseUrl: parsed.data.cloudBaseUrl,
      cloudApiKey: parsed.data.cloudApiKey,
      fallbackProviderApiKey: parsed.data.fallbackProviderApiKey,
    });

    const response = await fetch(`${resolved.baseUrl}/audio/speech`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${resolved.apiKey}`,
      },
      body: JSON.stringify({
        model: parsed.data.model || 'gpt-4o-mini-tts',
        voice: parsed.data.voice || 'alloy',
        input: parsed.data.text,
        speed: parsed.data.speed ?? 1.0,
        response_format: 'mp3',
      }),
      signal: AbortSignal.timeout(45000),
    });

    if (!response.ok || !response.body) {
      const text = await response.text().catch(() => '');
      return NextResponse.json(
        { error: `Cloud TTS request failed (${response.status}): ${text.slice(0, 260)}` },
        { status: response.status >= 400 && response.status < 600 ? response.status : 502 }
      );
    }

    return new Response(response.body, {
      status: 200,
      headers: {
        'Content-Type': 'audio/mpeg',
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    if (error instanceof ProviderConfigurationError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    const message = error instanceof Error ? error.message : 'Cloud TTS failed.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
