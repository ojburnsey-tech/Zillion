import type { DailyPuzzle } from '../data/puzzles';
import { normalize } from './normalize';
import { DIVE_LENGTH, MIN_PROMPT_CEILING } from './game';
import { GOLD_THRESHOLD, TIERS } from './tiers';

const TIER_POINTS = new Set(TIERS.map((tier) => tier.points));

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export const topScore = (puzzle: DailyPuzzle): number => Math.max(...puzzle.answers.map((a) => a.score));

export const diveCeiling = (puzzles: DailyPuzzle[]): number => puzzles.reduce((sum, p) => sum + topScore(p), 0);

export function validatePuzzles(
  puzzles: DailyPuzzle[],
  expectedCounts: Record<number, number> = {},
  goldRequiredIds: number[] = [],
): string[] {
  const errors: string[] = [];
  const ids = new Set<number>();
  const dates = new Set<string>();

  if (puzzles.length < DIVE_LENGTH) errors.push(`Need at least ${DIVE_LENGTH} puzzles to fill a dive`);

  for (const puzzle of puzzles) {
    const label = `Puzzle ${puzzle.id}`;
    if (!Number.isInteger(puzzle.id) || puzzle.id < 1) errors.push(`${label}: id must be a positive integer`);
    if (ids.has(puzzle.id)) errors.push(`${label}: duplicate id`);
    ids.add(puzzle.id);

    if (!DATE_PATTERN.test(puzzle.date) || Number.isNaN(Date.parse(`${puzzle.date}T00:00:00Z`))) {
      errors.push(`${label}: invalid date "${puzzle.date}"`);
    }
    if (dates.has(puzzle.date)) errors.push(`${label}: duplicate date ${puzzle.date}`);
    dates.add(puzzle.date);

    if (!puzzle.prompt.trim()) errors.push(`${label}: empty prompt`);
    if (puzzle.answers.length === 0) {
      errors.push(`${label}: has no answers`);
      continue;
    }

    const expected = expectedCounts[puzzle.id];
    if (expected !== undefined && puzzle.answers.length !== expected) {
      errors.push(`${label}: expected ${expected} answers, found ${puzzle.answers.length}`);
    }

    const owner = new Map<string, string>();
    for (const answer of puzzle.answers) {
      if (!TIER_POINTS.has(answer.score)) {
        errors.push(`${label}: ${answer.canonical} has invalid score ${answer.score}`);
      }
      for (const name of [answer.canonical, ...answer.aliases]) {
        const key = normalize(name);
        if (!key) {
          errors.push(`${label}: "${name}" normalises to an empty string`);
          continue;
        }
        const existing = owner.get(key);
        if (existing !== undefined && existing !== answer.canonical) {
          errors.push(`${label}: "${name}" (${answer.canonical}) collides with ${existing}`);
        }
        owner.set(key, answer.canonical);
      }
    }

    if (goldRequiredIds.includes(puzzle.id) && !puzzle.answers.some((a) => a.score >= GOLD_THRESHOLD)) {
      errors.push(`${label}: needs at least one answer scoring ${GOLD_THRESHOLD}+`);
    }
    if (topScore(puzzle) < MIN_PROMPT_CEILING) {
      errors.push(`${label}: top score ${topScore(puzzle)} is below ${MIN_PROMPT_CEILING}, so a dive could cap below Zillionaire`);
    }
  }
  return errors;
}
