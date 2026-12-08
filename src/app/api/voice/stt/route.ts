import { NextResponse } from 'next/server';
import {
  INTERVIEW_LANGUAGE_META,
  normalizeInterviewLanguage,
} from '@/lib/i18n';
import {
  ProviderConfigurationError,
  resolveGeminiTtsConfig,
  resolveVoiceCloudConfig,
} from '@/lib/llm/resolve-config';
import {
  buildFastGeminiThinkingConfig,
  isThinkingConfigRejectedError,
  isThinkingConfigSuppressed,
  markThinkingConfigUnsupported,
} from '@/lib/llm/thinking';
import {
  extractJsonObject,
  LANGUAGE_DISPLAY_NAMES,
} from '@/lib/prompts/interview';
import type { SpeechTranscriptMeta } from '@/lib/types';

export const runtime = 'nodejs';

const MAX_AUDIO_BYTES = 15 * 1024 * 1024;

interface GeminiSttResponsePayload {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
  }>;
  error?: { message?: string };
}

interface ParsedGeminiTranscript {
  transcript?: string;
  detectedLanguage?: string;
  usedOffTargetLanguage?: boolean;
  speakerNeed?: SpeechTranscriptMeta['speakerNeed'];
}

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const audioFile = formData.get('audio');
    if (!(audioFile instanceof File)) {
      return NextResponse.json({ error: 'Missing audio file.' }, { status: 400 });
    }
    if (audioFile.size > MAX_AUDIO_BYTES) {
      return NextResponse.json({ error: 'Audio file size exceeds 15 MB limit.' }, { status: 400 });
    }

    const engine = String(formData.get('engine') ?? 'cloud').trim();

    if (engine === 'gemini') {
      const geminiBaseUrl = String(formData.get('geminiBaseUrl') ?? '');
      const geminiApiKey = String(formData.get('geminiApiKey') ?? '');
      const fallbackProviderApiKey = String(formData.get('fallbackProviderApiKey') ?? '');
      const model = String(formData.get('model') ?? '').trim() || 'gemini-flash-latest';
      const rawTargetLanguage = String(formData.get('language') ?? '').trim();
      const targetLanguageLabel = rawTargetLanguage
        ? LANGUAGE_DISPLAY_NAMES[normalizeInterviewLanguage(rawTargetLanguage)]
        : 'English';

      const resolved = resolveGeminiTtsConfig({
        geminiBaseUrl,
        geminiApiKey,
        fallbackProviderApiKey,
      });

      const arrayBuffer = await audioFile.arrayBuffer();
      const base64Audio = Buffer.from(arrayBuffer).toString('base64');
      const mimeType = audioFile.type?.split(';')[0] || 'audio/webm';

      const prompt = `Transcribe the candidate audio verbatim (do not translate non-target languages; preserve mixed EN+ZH or code-switching). Return "" for silence.
Expected interview language: ${targetLanguageLabel}.
usedOffTargetLanguage=true only if speaking clearly unintended non-target sentences (technical loanwords are allowed, and Bilingual mode allows EN+ZH).
speakerNeed: "did_not_understand" | "stuck_expression" | "accidental_language_switch" | "normal".
JSON only: {"transcript":"","detectedLanguage":"English|Traditional Chinese|Simplified Chinese|Mixed (ZH+EN)|Japanese|Korean|Spanish|French|German|Unknown","usedOffTargetLanguage":false,"speakerNeed":"normal"}`;

      const timeoutMs = audioFile.size > 400_000 ? 60000 : 35000;
      const cacheKey = `${resolved.baseUrl}|${model}`;
      const thinkingConfig = !isThinkingConfigSuppressed(cacheKey)
        ? buildFastGeminiThinkingConfig(model)
        : undefined;

      const callGeminiStt = (withThinking: boolean) =>
        fetch(`${resolved.baseUrl}/models/${encodeURIComponent(model)}:generateContent`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': resolved.apiKey,
          },
          body: JSON.stringify({
            contents: [
              {
                role: 'user',
                parts: [
                  { text: prompt },
                  {
                    inlineData: {
                      mimeType,
                      data: base64Audio,
                    },
                  },
                ],
              },
            ],
            generationConfig: {
              temperature: 0.1,
              maxOutputTokens: 1024,
              responseMimeType: 'application/json',
              ...(withThinking && thinkingConfig ? { thinkingConfig } : {}),
            },
          }),
          signal: AbortSignal.any([request.signal, AbortSignal.timeout(timeoutMs)]),
        });

      let response = await callGeminiStt(Boolean(thinkingConfig));
      if (!response.ok && thinkingConfig) {
        const clonedText = await response.clone().text().catch(() => '');
        if (isThinkingConfigRejectedError(response.status, clonedText)) {
          markThinkingConfigUnsupported(cacheKey);
          response = await callGeminiStt(false);
        }
      }

      if (!response.ok) {
        const detail = await response.text().catch(() => '');
        return NextResponse.json(
          {
            error: `Gemini speech-to-text failed (HTTP ${response.status})${detail ? `: ${detail.slice(0, 180)}` : ''}`,
          },
          { status: response.status >= 400 && response.status < 600 ? response.status : 502 }
        );
      }

      const payload = (await response.json()) as GeminiSttResponsePayload;
      const rawText =
        payload.candidates?.[0]?.content?.parts
          ?.map((p) => p.text ?? '')
          .join('')
          .trim() ?? '';

      if (!rawText) {
        return NextResponse.json({
          text: '',
          detectedLanguage: 'Unknown',
          usedOffTargetLanguage: false,
          speakerNeed: 'normal',
        });
      }

      try {
        const parsed = extractJsonObject(
          rawText,
          'Invalid Gemini STT JSON'
        ) as ParsedGeminiTranscript;
        const validNeeds = new Set([
          'normal',
          'did_not_understand',
          'stuck_expression',
          'accidental_language_switch',
        ]);
        const speakerNeed =
          parsed.speakerNeed && validNeeds.has(parsed.speakerNeed)
            ? parsed.speakerNeed
            : 'normal';

        return NextResponse.json({
          text: String(parsed.transcript ?? '').trim(),
          detectedLanguage: String(parsed.detectedLanguage ?? 'Unknown').trim() || 'Unknown',
          usedOffTargetLanguage: Boolean(parsed.usedOffTargetLanguage),
          speakerNeed,
        });
      } catch {
        return NextResponse.json({
          text: rawText,
          detectedLanguage: 'Unknown',
          usedOffTargetLanguage: false,
          speakerNeed: 'normal',
        });
      }
    }

    const cloudBaseUrl = String(formData.get('cloudBaseUrl') ?? '');
    const cloudApiKey = String(formData.get('cloudApiKey') ?? '');
    const fallbackProviderApiKey = String(formData.get('fallbackProviderApiKey') ?? '');
    const model = String(formData.get('model') ?? '').trim() || 'whisper-1';
    const rawLanguage = String(formData.get('language') ?? '').trim();
    const autoDetectLanguage = String(formData.get('autoDetectLanguage') ?? '').trim() === 'true';

    const resolved = resolveVoiceCloudConfig({
      cloudBaseUrl,
      cloudApiKey,
      fallbackProviderApiKey,
    });

    const upstreamForm = new FormData();
    upstreamForm.append('file', audioFile, audioFile.name || 'recording.webm');
    upstreamForm.append('model', model);

    // Omit forced language hint when autoDetectLanguage is requested so Whisper transcribes multilingual speech accurately.
    if (rawLanguage && !autoDetectLanguage) {
      const normalized = normalizeInterviewLanguage(rawLanguage);
      const whisperCode = INTERVIEW_LANGUAGE_META[normalized]?.whisperCode;
      if (whisperCode) {
        upstreamForm.append('language', whisperCode);
      }
    }

    const response = await fetch(`${resolved.baseUrl}/audio/transcriptions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resolved.apiKey}`,
      },
      body: upstreamForm,
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(45000)]),
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      return NextResponse.json(
        {
          error: `Cloud speech-to-text failed (HTTP ${response.status})${detail ? `: ${detail.slice(0, 180)}` : ''}`,
        },
        { status: response.status || 502 }
      );
    }

    const data = (await response.json()) as { text?: string };
    return NextResponse.json({ text: data.text?.trim() ?? '' });
  } catch (err) {
    if (err instanceof ProviderConfigurationError) {
      return NextResponse.json({ error: err.message }, { status: errorStatus(err) });
    }
    const errName = (err as { name?: string })?.name;
    if (errName === 'TimeoutError' || errName === 'AbortError') {
      return NextResponse.json(
        {
          error:
            'Speech transcription timed out. Click Retry Transcription below to retry without re-recording.',
        },
        { status: 504 }
      );
    }
    const message = err instanceof Error ? err.message : 'Cloud speech-to-text failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

function errorStatus(err: ProviderConfigurationError): number {
  return err.status || 400;
}
