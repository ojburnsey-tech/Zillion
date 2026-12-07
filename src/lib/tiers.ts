import { THEORETICAL_MAX } from './rules';

export { THEORETICAL_MAX } from './rules';

export type TierId = 'plankton' | 'too-clever' | 'schooler' | 'rare' | 'deep' | 'zillion';

export interface Tier {
  id: TierId;
  name: string;
  points: number;
  color: string;
  emoji: string;
}

export const TIERS: readonly Tier[] = [
  { id: 'plankton', name: 'Plankton', points: 10, color: '#9fb8cb', emoji: '⬜' },
  { id: 'too-clever', name: 'Too Clever', points: 15, color: '#62dfeb', emoji: '🟩' },
  { id: 'schooler', name: 'Schooler', points: 30, color: '#63bff4', emoji: '🟦' },
  { id: 'rare', name: 'Rare', points: 60, color: '#ff7587', emoji: '🟥' },
  { id: 'deep', name: 'Deep Cut', points: 85, color: '#be9cff', emoji: '🟪' },
  { id: 'zillion', name: 'One in a Zillion', points: 100, color: '#ff9d7e', emoji: '🟨' },
];

export const GOLD_THRESHOLD = 100;
export const tierFor = (score: number): Tier => TIERS.find((tier) => tier.points === score) ?? TIERS[0];
export const isGold = (score: number): boolean => score === GOLD_THRESHOLD;

export interface Rank {
  name: string;
  min: number;
  max: number;
  tier: TierId;
}

export const RANKS: readonly Rank[] = [
  { name: 'Plankton', min: 0, max: 150, tier: 'plankton' },
  { name: 'Schooler', min: 151, max: 250, tier: 'schooler' },
  { name: 'Rare', min: 251, max: 350, tier: 'rare' },
  { name: 'Deep Cut', min: 351, max: 449, tier: 'deep' },
  { name: 'One in a Zillion', min: 450, max: THEORETICAL_MAX, tier: 'zillion' },
];

export function rankFor(score: number): Rank {
  return RANKS.find((rank) => score >= rank.min && score <= rank.max) ?? RANKS[0];
}
