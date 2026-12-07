import { describe, expect, it } from 'vitest';
import { descentDuration, sampleDescent, type Descent } from '../lib/descent';
import { waterColourAt } from '../lib/oceanScenery';
import { TIERS } from '../lib/tiers';

describe('descent motion', () => {
  it('moves the answer through most of its visible travel before the camera reaches the landing', () => {
    for (const tier of TIERS) {
      const duration = descentDuration(tier.id);
      const dive: Descent = { from: 2_000, to: 2_000 + tier.points * 10, startedAt: 0, duration, answer: 'Example', tier: tier.id };
      const enter = sampleDescent(dive, 0);
      const underway = sampleDescent(dive, duration / 3);
      const land = sampleDescent(dive, duration);
      expect(underway.screenY - enter.screenY).toBeGreaterThan((land.screenY - enter.screenY) * 0.8);
      expect(underway.depth).toBeLessThan((dive.from + dive.to) / 2);
      expect(land.depth).toBe(dive.to);
    }
  });

  it('interpolates the water colour through each depth band', () => {
    expect(waterColourAt(0)).not.toBe(waterColourAt(680));
    expect(waterColourAt(680)).not.toBe(waterColourAt(3_900));
    expect(waterColourAt(3_900)).not.toBe(waterColourAt(7_000));
    expect(waterColourAt(960)).toBe(waterColourAt(961));
  });
});
