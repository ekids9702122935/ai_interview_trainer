import { NextResponse } from 'next/server';
import {
  INTERVIEW_LANGUAGE_META,
  normalizeInterviewLanguage,
} from '@/lib/i18n';
import {
  ProviderConfigurationError,
  resolveVoiceCloudConfig,
} from '@/lib/llm/resolve-config';

const MAX_AUDIO_BYTES = 15 * 1024 * 1024;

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

    const cloudBaseUrl = String(formData.get('cloudBaseUrl') ?? '');
    const cloudApiKey = String(formData.get('cloudApiKey') ?? '');
    const fallbackProviderApiKey = String(formData.get('fallbackProviderApiKey') ?? '');
    const model = String(formData.get('model') ?? '').trim() || 'whisper-1';
    const rawLanguage = String(formData.get('language') ?? '').trim();

    const resolved = resolveVoiceCloudConfig({
      cloudBaseUrl,
      cloudApiKey,
      fallbackProviderApiKey,
    });

    const upstreamForm = new FormData();
    upstreamForm.append('file', audioFile, audioFile.name || 'recording.webm');
    upstreamForm.append('model', model);

    if (rawLanguage) {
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
