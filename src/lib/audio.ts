export type SoundKind = 'begin' | 'drop' | 'pop' | 'land' | 'gold' | 'strike' | 'timeout' | 'tick' | 'surface';

type AudioCtor = typeof AudioContext;

let context: AudioContext | null = null;
let unavailable = false;

function getContext(): AudioContext | null {
  if (unavailable) return null;
  try {
    if (!context) {
      const Ctor: AudioCtor | undefined =
        globalThis.AudioContext ?? (globalThis as unknown as { webkitAudioContext?: AudioCtor }).webkitAudioContext;
      if (!Ctor) {
        unavailable = true;
        return null;
      }
      context = new Ctor();
    }
    if (context.state === 'suspended') void context.resume().catch(() => undefined);
    return context;
  } catch {
    unavailable = true;
    return null;
  }
}

function tone(
  ctx: AudioContext,
  options: { type: OscillatorType; from: number; to?: number; start: number; duration: number; peak: number },
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const t0 = ctx.currentTime + options.start;
  osc.type = options.type;
  osc.frequency.setValueAtTime(options.from, t0);
  if (options.to) osc.frequency.exponentialRampToValueAtTime(options.to, t0 + options.duration);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(options.peak, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + options.duration);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + options.duration + 0.02);
}

export function playSound(kind: SoundKind): void {
  const ctx = getContext();
  if (!ctx) return;
  try {
    if (kind === 'begin') {
      tone(ctx, { type: 'sine', from: 130, to: 46, start: 0, duration: 0.75, peak: 0.11 });
      tone(ctx, { type: 'triangle', from: 490, to: 340, start: 0.16, duration: 0.34, peak: 0.035 });
    } else if (kind === 'drop') {
      tone(ctx, { type: 'sine', from: 1050, to: 850, start: 0, duration: 0.13, peak: 0.07 });
      tone(ctx, { type: 'sine', from: 220, to: 50, start: 0.12, duration: 1.12, peak: 0.15 });
    } else if (kind === 'land') {
      tone(ctx, { type: 'sine', from: 88, to: 43, start: 0, duration: 0.48, peak: 0.19 });
      tone(ctx, { type: 'triangle', from: 503, to: 400, start: 0.14, duration: 0.3, peak: 0.075 });
    } else if (kind === 'tick') {
      for (const start of [0, 0.125]) {
        tone(ctx, { type: 'sine', from: 870, start, duration: 0.095, peak: 0.09 });
      }
    } else if (kind === 'timeout') {
      tone(ctx, { type: 'triangle', from: 212, to: 52, start: 0, duration: 0.66, peak: 0.12 });
    } else if (kind === 'surface') {
      tone(ctx, { type: 'sine', from: 76, to: 588, start: 0, duration: 1.08, peak: 0.1 });
    } else if (kind === 'pop') {
      tone(ctx, { type: 'sine', from: 520, to: 880, start: 0, duration: 0.12, peak: 0.18 });
    } else if (kind === 'gold') {
      [784, 988, 1175, 1568].forEach((freq, i) =>
        tone(ctx, { type: 'triangle', from: freq, start: i * 0.07, duration: 0.55, peak: 0.12 }),
      );
      tone(ctx, { type: 'sine', from: 2349, start: 0.28, duration: 0.7, peak: 0.04 });
    } else {
      tone(ctx, { type: 'sawtooth', from: 220, to: 110, start: 0, duration: 0.22, peak: 0.08 });
      tone(ctx, { type: 'square', from: 160, to: 90, start: 0.03, duration: 0.2, peak: 0.04 });
    }
  } catch {
    unavailable = true;
  }
}
