export interface PcmFormat {
  sampleRate: number;
  channels: number;
  bitsPerSample: number;
}

export function isRawPcmMimeType(mimeType: string): boolean {
  const normalized = mimeType.toLowerCase();
  return normalized.startsWith('audio/l16') || normalized.startsWith('audio/pcm');
}

export function parsePcmMimeType(mimeType = ''): PcmFormat {
  let sampleRate = 24000;
  let channels = 1;
  let bitsPerSample = 16;

  const lower = mimeType.toLowerCase();
  if (lower.includes('l8')) {
    bitsPerSample = 8;
  } else if (lower.includes('l24')) {
    bitsPerSample = 24;
  }

  const rateMatch = lower.match(/rate=(\d+)/);
  if (rateMatch) {
    const parsedRate = Number.parseInt(rateMatch[1], 10);
    if (Number.isFinite(parsedRate) && parsedRate >= 8000 && parsedRate <= 192000) {
      sampleRate = parsedRate;
    }
  }

  const channelsMatch = lower.match(/channels=(\d+)/);
  if (channelsMatch) {
    const parsedChannels = Number.parseInt(channelsMatch[1], 10);
    if (Number.isFinite(parsedChannels) && parsedChannels >= 1 && parsedChannels <= 8) {
      channels = parsedChannels;
    }
  }

  return { sampleRate, channels, bitsPerSample };
}

/**
 * Wraps raw little-endian signed PCM bytes (e.g. Gemini native TTS 24kHz mono L16)
 * with a standard 44-byte RIFF/WAVE header so browsers can decode and play it in <audio>.
 */
export function wrapPcmAsWav(pcmBytes: Uint8Array, mimeType = 'audio/L16;codec=pcm;rate=24000'): Uint8Array {
  const { sampleRate, channels, bitsPerSample } = parsePcmMimeType(mimeType);
  const byteRate = (sampleRate * channels * bitsPerSample) / 8;
  const blockAlign = (channels * bitsPerSample) / 8;
  const dataSize = pcmBytes.byteLength;
  const wavBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(wavBuffer);

  const writeAscii = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i += 1) {
      view.setUint8(offset + i, value.charCodeAt(i));
    }
  };

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM fmt chunk size
  view.setUint16(20, 1, true); // AudioFormat = 1 (PCM)
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeAscii(36, 'data');
  view.setUint32(40, dataSize, true);

  const output = new Uint8Array(wavBuffer);
  output.set(pcmBytes, 44);
  return output;
}

function framePeakAmplitude(
  view: DataView,
  frame: number,
  channels: number
): number {
  let peak = 0;
  for (let ch = 0; ch < channels; ch += 1) {
    const sample = Math.abs(view.getInt16((frame * channels + ch) * 2, true));
    if (sample > peak) peak = sample;
  }
  return peak;
}

const PCM_SILENCE_THRESHOLD = 320;

/**
 * Strips leading dead silence from a raw 16-bit PCM chunk while leaving
 * trailing bytes intact so streaming playback begins without delay.
 */
export function trimLeadingPcmSilence(
  pcmBytes: Uint8Array,
  mimeType = 'audio/L16;codec=pcm;rate=24000'
): Uint8Array {
  const { sampleRate, channels, bitsPerSample } = parsePcmMimeType(mimeType);
  if (bitsPerSample !== 16) return pcmBytes;

  const blockAlign = channels * 2;
  const totalFrames = Math.floor(pcmBytes.byteLength / blockAlign);
  if (totalFrames < 4) return pcmBytes;

  const view = new DataView(pcmBytes.buffer, pcmBytes.byteOffset, pcmBytes.byteLength);
  let firstSpeechFrame = -1;
  for (let frame = 0; frame < totalFrames; frame += 1) {
    if (framePeakAmplitude(view, frame, channels) >= PCM_SILENCE_THRESHOLD) {
      firstSpeechFrame = frame;
      break;
    }
  }

  if (firstSpeechFrame === -1) {
    return pcmBytes;
  }

  const leadingPadFrames = Math.round(sampleRate * 0.02);
  const startFrame = Math.max(0, firstSpeechFrame - leadingPadFrames);
  return pcmBytes.subarray(startFrame * blockAlign);
}

/**
 * Strips trailing dead silence from a raw 16-bit PCM chunk while leaving
 * leading bytes intact for continuous chunk stitching.
 */
export function trimTrailingPcmSilence(
  pcmBytes: Uint8Array,
  mimeType = 'audio/L16;codec=pcm;rate=24000'
): Uint8Array {
  const { sampleRate, channels, bitsPerSample } = parsePcmMimeType(mimeType);
  if (bitsPerSample !== 16) return pcmBytes;

  const blockAlign = channels * 2;
  const totalFrames = Math.floor(pcmBytes.byteLength / blockAlign);
  if (totalFrames < 4) return pcmBytes;

  const view = new DataView(pcmBytes.buffer, pcmBytes.byteOffset, pcmBytes.byteLength);
  let lastSpeechFrame = -1;
  for (let frame = totalFrames - 1; frame >= 0; frame -= 1) {
    if (framePeakAmplitude(view, frame, channels) >= PCM_SILENCE_THRESHOLD) {
      lastSpeechFrame = frame;
      break;
    }
  }

  if (lastSpeechFrame === -1) {
    return pcmBytes;
  }

  const trailingPadFrames = Math.round(sampleRate * 0.04);
  const endFrame = Math.min(totalFrames, lastSpeechFrame + 1 + trailingPadFrames);
  return pcmBytes.subarray(0, endFrame * blockAlign);
}

/**
 * Strips excess leading/trailing dead silence from raw little-endian PCM buffers
 * while preserving brief natural speech padding so consonants are never clipped.
 */
export function trimPcmSilence(
  pcmBytes: Uint8Array,
  mimeType = 'audio/L16;codec=pcm;rate=24000'
): Uint8Array {
  const { sampleRate, channels, bitsPerSample } = parsePcmMimeType(mimeType);
  if (bitsPerSample !== 16) return pcmBytes;

  const blockAlign = channels * 2;
  const totalFrames = Math.floor(pcmBytes.byteLength / blockAlign);
  if (totalFrames < 4) return pcmBytes;

  const view = new DataView(pcmBytes.buffer, pcmBytes.byteOffset, pcmBytes.byteLength);

  let firstSpeechFrame = -1;
  for (let frame = 0; frame < totalFrames; frame += 1) {
    if (framePeakAmplitude(view, frame, channels) >= PCM_SILENCE_THRESHOLD) {
      firstSpeechFrame = frame;
      break;
    }
  }

  if (firstSpeechFrame === -1) {
    return pcmBytes;
  }

  let lastSpeechFrame = firstSpeechFrame;
  for (let frame = totalFrames - 1; frame >= firstSpeechFrame; frame -= 1) {
    if (framePeakAmplitude(view, frame, channels) >= PCM_SILENCE_THRESHOLD) {
      lastSpeechFrame = frame;
      break;
    }
  }

  const leadingPadFrames = Math.round(sampleRate * 0.025);
  const trailingPadFrames = Math.round(sampleRate * 0.045);
  const startFrame = Math.max(0, firstSpeechFrame - leadingPadFrames);
  const endFrame = Math.min(totalFrames, lastSpeechFrame + 1 + trailingPadFrames);

  return pcmBytes.subarray(startFrame * blockAlign, endFrame * blockAlign);
}

/**
 * Normalizes cleaned speech text so paragraph line breaks flow smoothly
 * without causing neural TTS engines to insert unnatural multi-second pauses.
 */
export function normalizeForContinuousSpeech(text: string): string {
  const cleaned = cleanTextForSpeech(text);
  if (!cleaned) return '';

  const lines = cleaned
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length === 0) return '';

  return lines
    .map((line, idx) => {
      if (idx === lines.length - 1) return line;
      return /[.!?。！？;；,，:—\-]$/.test(line) ? line : `${line}.`;
    })
    .join(' ');
}

/**
 * Groups consecutive speakable sentences into natural paragraph-sized chunks
 * so neural TTS generates continuous speech with fewer inter-sentence gaps.
 */
export function coalesceSpeakableChunks(sentences: string[], maxChars = 650): string[] {
  const merged: string[] = [];
  for (const raw of sentences) {
    const piece = raw.trim();
    if (!piece) continue;

    if (merged.length === 0) {
      merged.push(piece);
      continue;
    }

    const prev = merged[merged.length - 1];
    if (prev.length + 1 + piece.length <= maxChars) {
      merged[merged.length - 1] = `${prev} ${piece}`;
    } else {
      merged.push(piece);
    }
  }
  return merged;
}

/**
 * Estimates spoken duration units: CJK characters carry ~3x spoken syllables
 * compared to Latin characters.
 */
export function measureSpokenUnits(text: string): number {
  const cjkMatches = text.match(/[\u4E00-\u9FFF\u3040-\u30FF\uAC00-\uD7AF]/g);
  const cjkCount = cjkMatches ? cjkMatches.length : 0;
  const nonCjkCount = Math.max(0, text.length - cjkCount);
  return cjkCount * 3 + nonCjkCount;
}

/**
 * Splits continuous text into balanced multi-chunk segments for parallel TTS pipelining:
 * - Chunk 1 is at least `minFirstChunkUnits` (~7-10s of audio) so short greetings never play alone
 *   followed by a stall while Chunk 2 generates.
 * - Subsequent chunks target `maxChunkUnits` so parallel fetches complete well before Chunk 1 ends.
 */
export function splitIntoBalancedSpeechChunks(
  rawText: string,
  minFirstChunkUnits = 135,
  maxChunkUnits = 220
): string[] {
  const continuous = normalizeForContinuousSpeech(rawText);
  if (!continuous) return [];

  const sentences = splitIntoSpeakableSentences(continuous);
  if (sentences.length <= 1) {
    return sentences;
  }

  const chunks: string[] = [];
  let current = '';

  for (const sentence of sentences) {
    if (!current) {
      current = sentence;
      continue;
    }

    const candidate = `${current} ${sentence}`;
    const targetLimit =
      chunks.length === 0 ? Math.max(minFirstChunkUnits, maxChunkUnits) : maxChunkUnits;

    if (
      (chunks.length === 0 && measureSpokenUnits(current) < minFirstChunkUnits) ||
      measureSpokenUnits(candidate) <= targetLimit
    ) {
      current = candidate;
    } else {
      chunks.push(current);
      current = sentence;
    }
  }

  if (current) {
    if (
      chunks.length > 0 &&
      measureSpokenUnits(current) < 65 &&
      measureSpokenUnits(chunks[chunks.length - 1]) + measureSpokenUnits(current) <=
        maxChunkUnits + 70
    ) {
      chunks[chunks.length - 1] = `${chunks[chunks.length - 1]} ${current}`;
    } else {
      chunks.push(current);
    }
  }

  return chunks;
}

export function cleanTextForSpeech(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^[-*+]\s+/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

const ABBREVIATIONS = new Set([
  'mr',
  'mrs',
  'ms',
  'dr',
  'prof',
  'sr',
  'jr',
  'vs',
  'etc',
  'e.g',
  'i.e',
  'u.s',
  'no',
  'st',
  'fig',
  'inc',
  'ltd',
]);

function isBoundaryAtIndex(text: string, index: number): boolean {
  const ch = text[index];
  if (ch === '\n') {
    return true;
  }

  // CJK strong sentence punctuation can break immediately without requiring trailing whitespace.
  if (ch === '。' || ch === '！' || ch === '？') {
    return true;
  }

  if (ch !== '.' && ch !== '!' && ch !== '?') {
    return false;
  }

  const prev = index > 0 ? text[index - 1] : '';
  const next = index + 1 < text.length ? text[index + 1] : '';

  // Avoid splitting numbers like 3.5 or versions like v2.1.
  if (ch === '.' && /\d/.test(prev) && /\d/.test(next)) {
    return false;
  }

  // Require end-of-string, closing quote/paren, whitespace, or CJK next char.
  if (next && !/[\s"')\]\u3001\u3002\uFF0C\u4E00-\u9FFF]/.test(next)) {
    return false;
  }

  if (ch === '.') {
    const before = text.slice(Math.max(0, index - 8), index).toLowerCase();
    const tokenMatch = before.match(/([a-z.]+)$/);
    if (tokenMatch && ABBREVIATIONS.has(tokenMatch[1])) {
      return false;
    }
  }

  return true;
}

function isShortStub(segment: string): boolean {
  const hasCjk = /[\u4E00-\u9FFF\u3040-\u30FF\uAC00-\uD7AF]/.test(segment);
  return hasCjk ? segment.length < 4 : segment.length < 12;
}

export function splitIntoSpeakableSentences(text: string): string[] {
  const cleaned = cleanTextForSpeech(text);
  if (!cleaned) return [];

  const chunks: string[] = [];
  let start = 0;

  for (let i = 0; i < cleaned.length; i += 1) {
    if (!isBoundaryAtIndex(cleaned, i)) continue;

    // Include trailing closing quotes or parentheses if attached.
    let end = i + 1;
    while (end < cleaned.length && /["')\]]/.test(cleaned[end])) {
      end += 1;
    }

    const segment = cleaned.slice(start, end).trim();
    if (segment.length > 0) {
      if (chunks.length > 0 && isShortStub(segment) && chunks[chunks.length - 1].length < 140) {
        chunks[chunks.length - 1] = `${chunks[chunks.length - 1]} ${segment}`.trim();
      } else {
        chunks.push(segment);
      }
    }
    start = end;
    i = end - 1;
  }

  const tail = cleaned.slice(start).trim();
  if (tail.length > 0) {
    if (chunks.length > 0 && isShortStub(tail) && chunks[chunks.length - 1].length < 140) {
      chunks[chunks.length - 1] = `${chunks[chunks.length - 1]} ${tail}`.trim();
    } else {
      chunks.push(tail);
    }
  }

  return chunks;
}

/**
 * Extracts newly completed sentences from a growing streaming buffer.
 * Keeps any incomplete trailing fragment in the buffer until more tokens arrive
 * or streaming ends.
 */
export function extractCompleteSentencesFromBuffer(
  rawBuffer: string,
  emittedOffset: number
): { sentences: string[]; nextOffset: number } {
  const slice = rawBuffer.slice(emittedOffset);
  if (!slice.trim()) {
    return { sentences: [], nextOffset: emittedOffset };
  }

  // Wait for a clear sentence boundary followed by at least 1 character (or newline / CJK punct),
  // so abbreviations or decimals mid-token do not prematurely split.
  const sentences: string[] = [];
  let localStart = 0;

  for (let i = 0; i < slice.length; i += 1) {
    const ch = slice[i];
    const hasLookahead = i + 1 < slice.length || ch === '。' || ch === '！' || ch === '？' || ch === '\n';
    if (!hasLookahead) continue;
    if (!isBoundaryAtIndex(slice, i)) continue;

    let end = i + 1;
    while (end < slice.length && /["')\]]/.test(slice[end])) {
      end += 1;
    }

    const candidate = cleanTextForSpeech(slice.slice(localStart, end));
    if (!isShortStub(candidate)) {
      sentences.push(candidate);
      localStart = end;
      i = end - 1;
    }
  }

  return {
    sentences,
    nextOffset: emittedOffset + localStart,
  };
}

/**
 * Splits a long opening sentence at the earliest natural clause pause (comma / semicolon / dash)
 * once enough spoken context exists (>= minUnits) so cloud TTS starts synthesizing before a long
 * multi-clause first question finishes streaming.
 */
export function extractEarlyClauseFromBuffer(
  rawBuffer: string,
  emittedOffset = 0,
  minUnits = 52
): { clause: string | null; nextOffset: number } {
  const slice = rawBuffer.slice(emittedOffset);
  if (!slice.trim() || measureSpokenUnits(slice) < minUnits) {
    return { clause: null, nextOffset: emittedOffset };
  }

  for (let i = 0; i < slice.length; i += 1) {
    const ch = slice[i];
    const next = i + 1 < slice.length ? slice[i + 1] : '';
    const isClausePunct =
      ch === '，' ||
      ch === '；' ||
      ch === '—' ||
      ((ch === ',' || ch === ';') && /\s/.test(next));

    if (!isClausePunct) continue;

    // Avoid splitting inside numbers such as 10,000.
    const prev = i > 0 ? slice[i - 1] : '';
    if (ch === ',' && /\d/.test(prev) && /\d/.test(next)) continue;

    let end = i + 1;
    while (end < slice.length && /\s/.test(slice[end])) {
      end += 1;
    }

    const candidate = cleanTextForSpeech(slice.slice(0, end));
    if (candidate && measureSpokenUnits(candidate) >= 34) {
      return {
        clause: candidate,
        nextOffset: emittedOffset + end,
      };
    }
  }

  return { clause: null, nextOffset: emittedOffset };
}
