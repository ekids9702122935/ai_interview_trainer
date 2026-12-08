import { describe, expect, it } from 'vitest';
import { scoreVoiceNaturalness } from '@/hooks/useSpeechSynthesis';
import {
  cleanTextForSpeech,
  coalesceSpeakableChunks,
  extractCompleteSentencesFromBuffer,
  extractEarlyClauseFromBuffer,
  isRawPcmMimeType,
  measureSpokenUnits,
  normalizeForContinuousSpeech,
  parsePcmMimeType,
  splitIntoBalancedSpeechChunks,
  splitIntoSpeakableSentences,
  trimLeadingPcmSilence,
  trimPcmSilence,
  trimTrailingPcmSilence,
  wrapPcmAsWav,
} from '@/lib/voice/audio-utils';
import { analyzeCandidateInputLanguage } from '@/lib/voice/language-detect';
import { int16PcmToFloat32 } from '@/lib/voice/pcm-stream-player';

describe('audio-utils PCM and WAV wrapping', () => {
  it('identifies raw PCM mime types from Gemini TTS', () => {
    expect(isRawPcmMimeType('audio/L16;codec=pcm;rate=24000')).toBe(true);
    expect(isRawPcmMimeType('audio/pcm;rate=16000')).toBe(true);
    expect(isRawPcmMimeType('audio/wav')).toBe(false);
    expect(isRawPcmMimeType('audio/mpeg')).toBe(false);
  });

  it('parses PCM sample rate, channels, and bit depth with sensible defaults', () => {
    expect(parsePcmMimeType('audio/L16;codec=pcm;rate=24000')).toEqual({
      sampleRate: 24000,
      channels: 1,
      bitsPerSample: 16,
    });
    expect(parsePcmMimeType('audio/pcm;rate=48000;channels=2')).toEqual({
      sampleRate: 48000,
      channels: 2,
      bitsPerSample: 16,
    });
    expect(parsePcmMimeType('')).toEqual({
      sampleRate: 24000,
      channels: 1,
      bitsPerSample: 16,
    });
  });

  it('prepends a valid 44-byte RIFF/WAVE header around PCM payloads', () => {
    const pcm = new Uint8Array([0x01, 0x02, 0x03, 0x04]);
    const wav = wrapPcmAsWav(pcm, 'audio/L16;codec=pcm;rate=24000');

    expect(wav.byteLength).toBe(48);
    expect(String.fromCharCode(...wav.slice(0, 4))).toBe('RIFF');
    expect(String.fromCharCode(...wav.slice(8, 12))).toBe('WAVE');
    expect(String.fromCharCode(...wav.slice(12, 16))).toBe('fmt ');
    expect(String.fromCharCode(...wav.slice(36, 40))).toBe('data');

    const view = new DataView(wav.buffer);
    expect(view.getUint32(4, true)).toBe(40); // 36 + 4
    expect(view.getUint16(20, true)).toBe(1); // PCM format
    expect(view.getUint16(22, true)).toBe(1); // Mono
    expect(view.getUint32(24, true)).toBe(24000); // Sample rate
    expect(view.getUint32(28, true)).toBe(48000); // Byte rate = 24000 * 1 * 2
    expect(view.getUint16(34, true)).toBe(16); // Bits per sample
    expect(view.getUint32(40, true)).toBe(4); // Payload byte length
    expect(Array.from(wav.slice(44))).toEqual([1, 2, 3, 4]);
  });
});

describe('audio-utils sentence splitting and streaming extraction', () => {
  it('strips markdown formatting before speaking', () => {
    const cleaned = cleanTextForSpeech(
      '### Welcome\nTell me about **microservices** like [this service](https://example.com) and `Redis`.'
    );
    expect(cleaned).toBe(
      'Welcome\nTell me about microservices like this service and Redis.'
    );
  });

  it('splits English and CJK text into natural sentences without breaking numbers or e.g.', () => {
    const sentences = splitIntoSpeakableSentences(
      'Great work cutting p99 latency by 3.5x with Redis, e.g. via pipelining. Next, how did you handle failovers? 另外請說明容錯機制。再下一步怎麼做？'
    );
    expect(sentences).toEqual([
      'Great work cutting p99 latency by 3.5x with Redis, e.g. via pipelining.',
      'Next, how did you handle failovers?',
      '另外請說明容錯機制。',
      '再下一步怎麼做？',
    ]);
  });

  it('incrementally extracts only completed sentences from a streaming buffer', () => {
    const step1 = extractCompleteSentencesFromBuffer(
      'Thanks for joining today. Could you tell me about a distributed',
      0
    );
    expect(step1.sentences).toEqual(['Thanks for joining today.']);
    expect(step1.nextOffset).toBe('Thanks for joining today.'.length);

    const step2 = extractCompleteSentencesFromBuffer(
      'Thanks for joining today. Could you tell me about a distributed cache issue? And how',
      step1.nextOffset
    );
    expect(step2.sentences).toEqual([
      'Could you tell me about a distributed cache issue?',
    ]);
  });

  it('flushes long opening sentences at natural clause pauses while skipping tiny greetings', () => {
    const shortComma = extractEarlyClauseFromBuffer('Hi Alan, ', 0, 52);
    expect(shortComma.clause).toBeNull();

    const longSentence =
      'Hi Alan, welcome to your initial screening interview with EmerCom Technologies today, and thank you';
    const early = extractEarlyClauseFromBuffer(longSentence, 0, 52);
    expect(early.clause).toBe(
      'Hi Alan, welcome to your initial screening interview with EmerCom Technologies today,'
    );
    expect(early.nextOffset).toBeGreaterThan(20);
  });
});

describe('scoreVoiceNaturalness', () => {
  it('ranks Online/Natural/Neural voices above compact/legacy voices for the target locale', () => {
    const natural = scoreVoiceNaturalness(
      {
        name: 'Microsoft Aria Online (Natural) - English (United States)',
        lang: 'en-US',
        localService: false,
      },
      'en-US'
    );
    const google = scoreVoiceNaturalness(
      { name: 'Google US English', lang: 'en-US', localService: false },
      'en-US'
    );
    const compact = scoreVoiceNaturalness(
      { name: 'eSpeak en-US', lang: 'en-US', localService: true },
      'en-US'
    );
    const wrongLang = scoreVoiceNaturalness(
      { name: 'Google 日本語', lang: 'ja-JP', localService: false },
      'en-US'
    );

    expect(natural).toBeGreaterThan(google);
    expect(google).toBeGreaterThan(compact);
    expect(wrongLang).toBeLessThan(0);
  });
});

describe('trimPcmSilence & coalesceSpeakableChunks', () => {
  it('strips excessive leading and trailing PCM silence while preserving padded speech', () => {
    const sampleRate = 24000;
    const totalFrames = 24000; // 1.0s
    const pcm = new Uint8Array(totalFrames * 2);
    const view = new DataView(pcm.buffer);

    // Put active speech between 0.40s and 0.60s
    for (let f = 9600; f < 14400; f += 1) {
      view.setInt16(f * 2, 1800, true);
    }

    const trimmed = trimPcmSilence(pcm, 'audio/L16;codec=pcm;rate=24000');
    const trimmedFrames = trimmed.byteLength / 2;

    // 200ms speech + 25ms lead + 45ms tail = 270ms (6480 frames)
    const expectedFrames =
      14400 - 9600 + Math.round(sampleRate * 0.025) + Math.round(sampleRate * 0.045);
    expect(trimmedFrames).toBe(expectedFrames);
    expect(trimmedFrames).toBeLessThan(totalFrames);
  });

  it('trims leading and trailing PCM silence independently for progressive streaming', () => {
    const totalFrames = 24000;
    const pcm = new Uint8Array(totalFrames * 2);
    const view = new DataView(pcm.buffer);

    for (let f = 9600; f < 14400; f += 1) {
      view.setInt16(f * 2, 1800, true);
    }

    const trimmedLead = trimLeadingPcmSilence(pcm, 'audio/L16;codec=pcm;rate=24000');
    const leadFrames = trimmedLead.byteLength / 2;
    // Leaves tail intact while keeping 20ms lead pad: (24000 - (9600 - 480)) = 14880
    expect(leadFrames).toBe(totalFrames - (9600 - 480));

    const trimmedTail = trimTrailingPcmSilence(pcm, 'audio/L16;codec=pcm;rate=24000');
    const tailFrames = trimmedTail.byteLength / 2;
    // Leaves head intact while keeping 40ms tail pad: (14400 + 960) = 15360
    expect(tailFrames).toBe(14400 + 960);
  });

  it('converts Int16LE PCM bytes to Float32 audio samples and safely ignores trailing odd byte', () => {
    const buf = new Uint8Array(5);
    const view = new DataView(buf.buffer);
    view.setInt16(0, -32768, true);
    view.setInt16(2, 32767, true);
    buf[4] = 0xff; // trailing odd byte should be ignored

    const samples = int16PcmToFloat32(buf);
    expect(samples).toHaveLength(2);
    expect(samples[0]).toBeCloseTo(-1, 5);
    expect(samples[1]).toBeCloseTo(1, 5);
  });

  it('coalesces consecutive short sentences into continuous paragraph blocks', () => {
    const coalesced = coalesceSpeakableChunks(
      [
        'Thanks for joining.',
        'Tell me about your microservice caching work.',
        'How did you prevent thundering herds?',
      ],
      650
    );
    expect(coalesced).toEqual([
      'Thanks for joining. Tell me about your microservice caching work. How did you prevent thundering herds?',
    ]);
  });

  it('normalizes greeting-to-question paragraph breaks into single-take continuous speech', () => {
    const sample =
      "Hi Alan, thanks for joining me today—it's great to meet you!\n\nLooking at your background at UCare, you've handled a nice blend of Zephyr RTOS firmware and hands-on PCB design for production. To kick things off, could you walk me through a specific hardware or firmware trade-off you had to make on one of your BLE sensing products to ensure high reliability in mass production?";

    const continuous = normalizeForContinuousSpeech(sample);
    expect(continuous).not.toContain('\n');
    expect(continuous).toContain("it's great to meet you! Looking at your background at UCare");

    const coalesced = coalesceSpeakableChunks(splitIntoSpeakableSentences(continuous), 650);
    expect(coalesced).toHaveLength(1);
  });

  it('splits into balanced chunks for parallel TTS pipelining without isolating short greetings', () => {
    const sample =
      "Hi Alan, thanks for joining me today—it's great to meet you!\n\nLooking at your background at UCare, you've handled a nice blend of Zephyr RTOS firmware and hands-on PCB design for production. To kick things off, could you walk me through a specific hardware or firmware trade-off you had to make on one of your BLE sensing products to ensure high reliability in mass production?";

    const balanced = splitIntoBalancedSpeechChunks(sample, 135, 220);
    expect(balanced).toHaveLength(2);
    // Chunk 1 merges the greeting + next sentence so playback runs ~10s while Chunk 2 preloads
    expect(balanced[0]).toContain("it's great to meet you!");
    expect(balanced[0]).toContain('Looking at your background at UCare');
    expect(measureSpokenUnits(balanced[0])).toBeGreaterThanOrEqual(135);
    expect(balanced[1]).toContain('To kick things off');
  });
});

describe('analyzeCandidateInputLanguage', () => {
  it('flags Chinese spoken during an English interview as off-target requiring rescue', () => {
    const alert = analyzeCandidateInputLanguage(
      '抱歉我剛才沒聽懂這個問題，我想表達的是快取穿透要怎麼處理',
      'en-US'
    );
    expect(alert).toMatchObject({
      usedOffTargetLanguage: true,
      needsRescue: true,
      detectedLanguage: 'Chinese',
    });
  });

  it('flags mixed Chinese and English during an English interview', () => {
    const alert = analyzeCandidateInputLanguage(
      'In our Redis layer, 我當時用布隆過濾器來避免 penetration',
      'en-US'
    );
    expect(alert).toMatchObject({
      usedOffTargetLanguage: true,
      needsRescue: true,
      reason: 'mixed_language',
    });
  });

  it('allows normal English answers and Bilingual mode code-switching without false alarms', () => {
    expect(
      analyzeCandidateInputLanguage(
        'We reduced p99 latency by introducing request coalescing.',
        'en-US'
      )
    ).toBeNull();

    expect(
      analyzeCandidateInputLanguage(
        'In our Redis layer, 我當時用布隆過濾器來處理高併發讀取',
        'bilingual-en-zh'
      )
    ).toBeNull();
  });

  it('flags confusion cues even when spoken in the target language', () => {
    const alert = analyzeCandidateInputLanguage(
      "Sorry, I didn't catch that. Could you repeat the question?",
      'en-US'
    );
    expect(alert).toMatchObject({
      usedOffTargetLanguage: false,
      needsRescue: true,
      reason: 'did_not_understand',
    });
  });
});
