import type { TierId } from './tiers';

export interface Descent {
  from: number;
  to: number;
  startedAt: number;
  duration: number;
  answer: string;
  tier: TierId;
}

const descentTimes: Record<TierId, number> = {
  plankton: 3_400,
  'too-clever': 3_000,
  schooler: 3_000,
  rare: 3_400,
  deep: 4_300,
  zillion: 4_600,
};

export function descentDuration(tier: TierId): number {
  return descentTimes[tier];
}

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const smoothstep = (value: number) => value * value * (3 - 2 * value);

export function sampleDescent(descent: Descent, now: number) {
  const progress = clamp((now - descent.startedAt) / descent.duration);
  // The capsule drops into frame faster than the camera completes its dive.
  const drop = clamp((progress - 0.035) / 0.54);
  const screenY = 0.405 + 0.208 * (1 - (1 - drop) ** 2.4);
  const travel = smoothstep(clamp((progress - 0.055) / 0.87)) ** 0.82;
  const drift = Math.sin(progress * 15) * Math.sin(progress * Math.PI) * 12;
  return { progress, travel, screenY, drift, depth: descent.from + (descent.to - descent.from) * travel };
}
