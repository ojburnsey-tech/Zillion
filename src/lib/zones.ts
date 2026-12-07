import { MAX_DEPTH } from './rules';

export { MAX_DEPTH } from './rules';

export interface OceanZone {
  name: string;
  from: number;
  to: number;
  color: string;
}

export const ZONES: readonly OceanZone[] = [
  { name: 'Sunlight zone', from: 0, to: 200, color: '#1d5b78' },
  { name: 'Twilight zone', from: 200, to: 1000, color: '#16405a' },
  { name: 'Midnight zone', from: 1000, to: 4000, color: '#0e2537' },
  { name: 'Abyssal zone', from: 4000, to: 6000, color: '#081420' },
  { name: 'Trench', from: 6000, to: MAX_DEPTH, color: '#101d2c' },
];

export function zoneFor(metres: number): OceanZone {
  if (metres >= MAX_DEPTH) return { name: 'Seafloor', from: MAX_DEPTH, to: MAX_DEPTH, color: '#192932' };
  return ZONES.find((z) => metres >= z.from && metres < z.to) ?? ZONES[ZONES.length - 1];
}

