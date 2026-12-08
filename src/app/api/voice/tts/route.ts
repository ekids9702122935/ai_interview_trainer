import { NextResponse } from 'next/server';
import {
  ProviderConfigurationError,
  resolveGeminiTtsConfig,
  resolveVoiceCloudConfig,
} from '@/lib/llm/resolve-config';
import { parseSseBuffer } from '@/lib/llm/sse-parser';
import { voiceTtsRequestSchema } from '@/lib/llm/validation';
import {
  isRawPcmMimeType,
  trimLeadingPcmSilence,
  trimPcmSilence,
  wrapPcmAsWav,
} from '@/lib/voice/audio-utils';

export const runtime = 'nodejs';

const geminiStreamSupportCache = new Map<string, boolean>();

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

function buildGeminiTtsRequestBody(text: string, voiceName: string) {
  return JSON.stringify({
    contents: [
      {
        role: 'user',
        parts: [{ text }],
      },
    ],
    generationConfig: {
      temperature: 0.7,
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: {
            voiceName,
          },
        },
      },
    },
  });
}

function extractInlineAudioChunks(payload: GeminiGenerateContentResponse): Array<{
  bytes: Uint8Array;
  mimeType: string;
}> {
  const parts = payload.candidates?.[0]?.content?.parts ?? [];
  const results: Array<{ bytes: Uint8Array; mimeType: string }> = [];
  for (const part of parts) {
    if (part.inlineData?.data) {
      results.push({
        bytes: new Uint8Array(Buffer.from(part.inlineData.data, 'base64')),
        mimeType: part.inlineData.mimeType || 'audio/L16;codec=pcm;rate=24000',
      });
    }
  }
  return results;
}

export async function POST(req: Request) {
  const startedAt = Date.now();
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
      const requestBody = buildGeminiTtsRequestBody(parsed.data.text, voiceName);
      const streamSupportKey = `${resolved.baseUrl}|${model}`;

      // Progressive streaming path: stream raw PCM audio bytes as SSE audio chunks arrive.
      if (parsed.data.stream && geminiStreamSupportCache.get(streamSupportKey) !== false) {
        const streamRes = await fetch(
          `${resolved.baseUrl}/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': resolved.apiKey,
            },
            body: requestBody,
            signal: AbortSignal.timeout(15000),
          }
        );

        if (streamRes.ok && streamRes.body) {
          geminiStreamSupportCache.set(streamSupportKey, true);
          const upstreamReader = streamRes.body.getReader();
          const decoder = new TextDecoder();
          let sseBuffer = '';
          let isFirstChunk = true;

          const pcmStream = new ReadableStream<Uint8Array>({
            async pull(controller) {
              try {
                while (true) {
                  const { done, value } = await upstreamReader.read();
                  if (done) {
                    if (sseBuffer.trim()) {
                      const { events } = parseSseBuffer(`${sseBuffer}\n\n`);
                      sseBuffer = '';
                      for (const evt of events) {
                        try {
                          const payload = JSON.parse(evt) as GeminiGenerateContentResponse;
                          for (const chunk of extractInlineAudioChunks(payload)) {
                            const out =
                              isFirstChunk && isRawPcmMimeType(chunk.mimeType)
                                ? trimLeadingPcmSilence(chunk.bytes, chunk.mimeType)
                                : chunk.bytes;
                            if (out.byteLength > 0) {
                              isFirstChunk = false;
                              controller.enqueue(out);
                            }
                          }
                        } catch {
                          // Ignore partial JSON tails.
                        }
                      }
                    }
                    controller.close();
                    return;
                  }

                  sseBuffer += decoder.decode(value, { stream: true });
                  const { events, remainder } = parseSseBuffer(sseBuffer);
                  sseBuffer = remainder;

                  let emittedAny = false;
                  for (const evt of events) {
                    let payload: GeminiGenerateContentResponse;
                    try {
                      payload = JSON.parse(evt) as GeminiGenerateContentResponse;
                    } catch {
                      continue;
                    }
                    for (const chunk of extractInlineAudioChunks(payload)) {
                      const out =
                        isFirstChunk && isRawPcmMimeType(chunk.mimeType)
                          ? trimLeadingPcmSilence(chunk.bytes, chunk.mimeType)
                          : chunk.bytes;
                      if (out.byteLength > 0) {
                        isFirstChunk = false;
                        emittedAny = true;
                        controller.enqueue(out);
                      }
                    }
                  }

                  if (emittedAny) {
                    return;
                  }
                }
              } catch (err) {
                controller.error(err);
              }
            },
            cancel() {
              void upstreamReader.cancel().catch(() => {});
            },
          });

          return new Response(pcmStream, {
            status: 200,
            headers: {
              'Content-Type': 'audio/L16;codec=pcm;rate=24000',
              'X-Audio-Format': 'pcm-stream',
              'X-TTS-Latency-Ms': String(Date.now() - startedAt),
              'Cache-Control': 'no-store',
            },
          });
        }

        // Fall back to standard generateContent and remember capability so later chunks skip failed SSE round-trips.
        if (streamRes.status === 400 || streamRes.status === 404) {
          geminiStreamSupportCache.set(streamSupportKey, false);
        } else {
          const text = await streamRes.text().catch(() => '');
          return NextResponse.json(
            {
              error: `Gemini Neural Voice request failed (${streamRes.status}): ${text.slice(0, 260)}`,
            },
            {
              status:
                streamRes.status >= 400 && streamRes.status < 600
                  ? streamRes.status
                  : 502,
            }
          );
        }
      }

      const response = await fetch(
        `${resolved.baseUrl}/models/${encodeURIComponent(model)}:generateContent`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': resolved.apiKey,
          },
          body: requestBody,
          signal: AbortSignal.timeout(15000),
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
      const chunks = extractInlineAudioChunks(payload);
      const audioPart = chunks[0];

      if (!audioPart) {
        return NextResponse.json(
          { error: payload.error?.message || 'Gemini Neural Voice returned no audio data.' },
          { status: 502 }
        );
      }

      if (isRawPcmMimeType(audioPart.mimeType)) {
        const trimmedPcm = trimPcmSilence(audioPart.bytes, audioPart.mimeType);
        const wavBytes = wrapPcmAsWav(trimmedPcm, audioPart.mimeType);
        return new Response(Buffer.from(wavBytes), {
          status: 200,
          headers: {
            'Content-Type': 'audio/wav',
            'X-TTS-Latency-Ms': String(Date.now() - startedAt),
            'Cache-Control': 'no-store',
          },
        });
      }

      return new Response(Buffer.from(audioPart.bytes), {
        status: 200,
        headers: {
          'Content-Type': audioPart.mimeType,
          'X-TTS-Latency-Ms': String(Date.now() - startedAt),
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
      signal: AbortSignal.timeout(15000),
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
        'X-TTS-Latency-Ms': String(Date.now() - startedAt),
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
