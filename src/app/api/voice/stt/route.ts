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

      const prompt = `Transcribe this interview candidate audio verbatim.

Rules:
1. Transcribe the EXACT words and language(s) actually spoken by the speaker. If they speak Mandarin/Traditional Chinese, Taiwanese, Japanese, Korean, English, or mix languages (code-switching), preserve every language verbatim — DO NOT translate non-target speech into the target language.
2. Ignore silence; if there is no clear speech, return "".
3. Target expected interview language: ${targetLanguageLabel}.
4. Set "usedOffTargetLanguage" to true ONLY if the candidate used a clearly unintended language relative to the expected interview language (for example, speaking full Chinese sentences or Chinese fillers when expected to speak English, unless Bilingual mode is active). Normal technical loanwords (e.g. Kubernetes, React, API) inside another language do NOT count as off-target.
5. Set "speakerNeed" to one of:
   - "did_not_understand": candidate indicates they didn't understand, missed the question, or asked to repeat/rephrase
   - "stuck_expression": candidate explicitly struggles to express an idea in the target language or asks how to say something
   - "accidental_language_switch": candidate accidentally replied in a different language (e.g. Chinese in an English interview)
   - "normal": standard interview answer

Return strictly valid JSON:
{
  "transcript": "exact spoken words verbatim",
  "detectedLanguage": "English | Traditional Chinese | Simplified Chinese | Mixed (ZH+EN) | Japanese | Korean | Spanish | French | German | Unknown",
  "usedOffTargetLanguage": false,
  "speakerNeed": "normal"
}`;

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
              responseMimeType: 'application/json',
            },
          }),
          signal: AbortSignal.any([request.signal, AbortSignal.timeout(45000)]),
        }
      );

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
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    const message = err instanceof Error ? err.message : 'Cloud speech-to-text failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
