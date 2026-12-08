export type CallSoundKind = 'join' | 'stage' | 'mic-open';

function resolveAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const win = window as typeof window & {
    webkitAudioContext?: typeof AudioContext;
  };
  const AudioCtx = window.AudioContext || win.webkitAudioContext;
  if (!AudioCtx) return null;
  try {
    return new AudioCtx();
  } catch {
    return null;
  }
}

function scheduleTone(
  ctx: AudioContext,
  freq: number,
  startOffsetSec: number,
  durationSec: number,
  peakGain: number
) {
  const start = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, start);

  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(peakGain, start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + durationSec + 0.02);
}

/**
 * Plays a gentle synthesized Web Audio meeting chime with zero external audio assets.
 */
export function playCallSound(kind: CallSoundKind): void {
  const ctx = resolveAudioContext();
  if (!ctx) return;

  try {
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    if (kind === 'join') {
      scheduleTone(ctx, 523.25, 0, 0.14, 0.05);
      scheduleTone(ctx, 659.25, 0.1, 0.18, 0.06);
      window.setTimeout(() => void ctx.close().catch(() => {}), 450);
      return;
    }

    if (kind === 'stage') {
      scheduleTone(ctx, 440, 0, 0.12, 0.045);
      scheduleTone(ctx, 554.37, 0.09, 0.13, 0.05);
      scheduleTone(ctx, 659.25, 0.18, 0.2, 0.06);
      window.setTimeout(() => void ctx.close().catch(() => {}), 550);
      return;
    }

    scheduleTone(ctx, 587.33, 0, 0.09, 0.035);
    window.setTimeout(() => void ctx.close().catch(() => {}), 250);
  } catch {
    void ctx.close().catch(() => {});
  }
}
