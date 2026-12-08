/**
 * Converts little-endian 16-bit signed PCM bytes to normalized [-1, 1] Float32 samples.
 * Truncates any trailing odd byte safely.
 */
export function int16PcmToFloat32(pcmBytes: Uint8Array): Float32Array {
  const sampleCount = Math.floor(pcmBytes.byteLength / 2);
  const floatSamples = new Float32Array(sampleCount);
  if (sampleCount === 0) return floatSamples;

  const view = new DataView(pcmBytes.buffer, pcmBytes.byteOffset, sampleCount * 2);
  for (let i = 0; i < sampleCount; i += 1) {
    const sample = view.getInt16(i * 2, true);
    floatSamples[i] = sample < 0 ? sample / 32768 : sample / 32767;
  }
  return floatSamples;
}

/**
 * Progressive Web Audio PCM stream scheduler that plays incoming 24kHz mono L16 chunks
 * as soon as the first network chunk arrives, keeping 0ms gaps across sentences.
 */
export class GaplessPcmStreamPlayer {
  private ctx: AudioContext | null = null;
  private sampleRate = 24000;
  private nextStartTime = 0;
  private carryByte: number | null = null;
  private activeSources = new Set<AudioBufferSourceNode>();
  private drainResolvers: Array<() => void> = [];
  private firstAudioFiredInTurn = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const win = window as typeof window & {
      webkitAudioContext?: typeof AudioContext;
    };
    const AudioCtx = window.AudioContext || win.webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx || this.ctx.state === 'closed') {
      try {
        this.ctx = new AudioCtx({ sampleRate: this.sampleRate });
      } catch {
        this.ctx = new AudioCtx();
      }
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  public beginTurn(): void {
    this.firstAudioFiredInTurn = false;
    this.carryByte = null;
  }

  public resetCarry(): void {
    this.carryByte = null;
  }

  public enqueuePcmBytes(
    chunk: Uint8Array,
    playbackRate: number,
    onFirstAudioStart?: () => void
  ): void {
    if (chunk.byteLength === 0) return;

    const ctx = this.ensureContext();
    if (!ctx) return;

    let combined = chunk;
    if (this.carryByte !== null) {
      combined = new Uint8Array(chunk.byteLength + 1);
      combined[0] = this.carryByte;
      combined.set(chunk, 1);
      this.carryByte = null;
    }

    if (combined.byteLength % 2 === 1) {
      this.carryByte = combined[combined.byteLength - 1];
      combined = combined.subarray(0, combined.byteLength - 1);
    }

    if (combined.byteLength < 2) return;

    const floatSamples = int16PcmToFloat32(combined);
    if (floatSamples.length === 0) return;

    const audioBuffer = ctx.createBuffer(1, floatSamples.length, this.sampleRate);
    audioBuffer.copyToChannel(new Float32Array(floatSamples), 0);

    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    const safeRate = Math.max(0.5, Math.min(2, playbackRate || 1));
    source.playbackRate.value = safeRate;
    source.connect(ctx.destination);

    const now = ctx.currentTime;
    const startAt = Math.max(now + 0.015, this.nextStartTime);
    this.nextStartTime = startAt + audioBuffer.duration / safeRate;

    this.activeSources.add(source);
    source.onended = () => {
      source.disconnect();
      this.activeSources.delete(source);
      if (this.activeSources.size === 0) {
        this.nextStartTime = 0;
        const resolvers = this.drainResolvers.splice(0);
        resolvers.forEach((resolve) => resolve());
      }
    };

    if (!this.firstAudioFiredInTurn) {
      this.firstAudioFiredInTurn = true;
      onFirstAudioStart?.();
    }

    source.start(startAt);
  }

  public setPlaybackRate(rate: number): void {
    const safeRate = Math.max(0.5, Math.min(2, rate || 1));
    for (const source of this.activeSources) {
      source.playbackRate.value = safeRate;
    }
  }

  public async waitForDrain(): Promise<void> {
    if (this.activeSources.size === 0) return;
    await new Promise<void>((resolve) => {
      this.drainResolvers.push(resolve);
    });
  }

  public stop(): void {
    for (const source of this.activeSources) {
      source.onended = null;
      try {
        source.stop();
      } catch {
        // Ignore already-stopped nodes.
      }
      source.disconnect();
    }
    this.activeSources.clear();
    this.nextStartTime = 0;
    this.carryByte = null;
    this.firstAudioFiredInTurn = false;
    const resolvers = this.drainResolvers.splice(0);
    resolvers.forEach((resolve) => resolve());
  }

  public dispose(): void {
    this.stop();
    if (this.ctx && this.ctx.state !== 'closed') {
      void this.ctx.close().catch(() => {});
    }
    this.ctx = null;
  }
}
