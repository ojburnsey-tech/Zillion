import { describe, expect, it } from 'vitest';
import { ARCHIVE_IDS } from '../data/archive';
import { POOL_IDS, getPuzzle, BANK_PUZZLES, EXPECTED_SEED_COUNTS, GOLD_REQUIRED_IDS, PUZZLE_META, PUZZLES, SEED_PUZZLES, type DailyPuzzle } from '../data/puzzles';
import { addDays, diveForDate, drawQuestionRound, pickVariedDive } from '../lib/dates';
import { TIERS } from '../lib/tiers';
import { diveCeiling, validatePuzzles } from '../lib/validate';

describe('seed dataset', () => {
  it('passes full validation with exact seed counts', () => {
    expect(validatePuzzles(PUZZLES, EXPECTED_SEED_COUNTS, GOLD_REQUIRED_IDS)).toEqual([]);
    expect(Object.keys(EXPECTED_SEED_COUNTS).map(Number)).toEqual(BANK_PUZZLES.slice(0, 36).map((p) => p.id));
  });

  it('has the exact answer counts per category', () => {
    expect(SEED_PUZZLES.map((p) => p.answers.length)).toEqual([44, 118, 50, 12, 13]);
  });

  it('uses consecutive ids and dates from 2026-01-01', () => {
    expect(SEED_PUZZLES.map((p) => p.id)).toEqual([1, 2, 3, 4, 5]);
    BANK_PUZZLES.forEach((p, i) => {
      expect(p.id).toBe(i + 1);
      expect(p.date).toBe(addDays('2026-01-01', i));
    });
  });

  it('keeps every score an integer between 1 and 100 with a 96+ answer per puzzle', () => {
    for (const puzzle of SEED_PUZZLES) {
      for (const a of puzzle.answers) {
        expect(Number.isInteger(a.score)).toBe(true);
        expect(a.score).toBeGreaterThanOrEqual(1);
        expect(a.score).toBeLessThanOrEqual(100);
      }
      expect(puzzle.answers.some((a) => a.score >= 96)).toBe(true);
    }
  });

  it('uses six exact scoring tiers and fills every active dive with broad prompts and a 700-point ceiling', () => {
    const scores = TIERS.map((tier) => tier.points);
    expect(scores).toEqual([10, 15, 30, 60, 85, 100]);
    expect(POOL_IDS.length).toBeGreaterThanOrEqual(70);
    const active = POOL_IDS.map((id) => getPuzzle(id)!);
    expect(new Set(active.flatMap((puzzle) => puzzle.answers.map((a) => a.score)))).toEqual(new Set(scores));
    for (let day = 0; day < 30; day++) {
      const dive = diveForDate(addDays('2026-01-01', day)).map((id) => getPuzzle(id)!);
      expect(dive).toHaveLength(7);
      expect(dive.every((puzzle) => puzzle.answers.length >= 30)).toBe(true);
      expect(diveCeiling(dive)).toBe(700);
    }
  });

  it('uses general-knowledge questions and limits repeat topics in practice and upcoming daily dives', () => {
    for (let day = 0; day < 60; day++) {
      const expectedDate = addDays('2026-12-07', day);
      for (const ids of [pickVariedDive(day), diveForDate(expectedDate)]) {
        expect(new Set(ids).size).toBe(7);
        const counts = new Map<string, number>();
        for (const id of ids) {
          expect(POOL_IDS).toContain(id);
          const category = PUZZLE_META[id]?.group;
          const group = category === 'football' ? 'sport' : category ?? 'general';
          counts.set(group, (counts.get(group) ?? 0) + 1);
        }
        expect(Math.max(...counts.values())).toBeLessThanOrEqual(2);
      }
    }
  });

  it('uses every question before repeating and avoids the previous practice dive across rotations', () => {
    let seen: number[] = [];
    let previous: number[] = [];
    const sequence: number[] = [];
    for (let index = 0; index < 40; index++) {
      const draw = drawQuestionRound(23911 + index * 997, seen, previous);
      expect(draw.ids).toHaveLength(7);
      expect(new Set(draw.ids).size).toBe(7);
      expect(draw.ids.filter((id) => previous.includes(id))).toEqual([]);
      sequence.push(...draw.ids);
      seen = JSON.parse(JSON.stringify(draw.seen));
      previous = draw.ids;
    }
    expect(new Set(sequence.slice(0, POOL_IDS.length))).toEqual(new Set(POOL_IDS));
    expect(new Set(sequence.slice(POOL_IDS.length, POOL_IDS.length * 2))).toEqual(new Set(POOL_IDS));
  });

  it('serves a complete deterministic daily rotation', () => {
    const count = Math.ceil(POOL_IDS.length / 7);
    const dates = Array.from({ length: count }, (_, index) => addDays('2026-12-07', index));
    const reversed = [...dates].reverse().map((date) => diveForDate(date)).reverse();
    const rounds = dates.map((date) => diveForDate(date));
    expect(rounds).toEqual(reversed);
    expect(new Set(rounds.flat().slice(0, POOL_IDS.length))).toEqual(new Set(POOL_IDS));
  });

  it('never names answers in prompts or notes', () => {
    for (const puzzle of BANK_PUZZLES) {
      const shown = `${puzzle.prompt} ${PUZZLE_META[puzzle.id]?.note ?? ''}`.toLowerCase();
      const leaks = puzzle.answers
        .filter((a) => a.canonical.length > 3)
        .filter((a) => new RegExp(`\\b${a.canonical.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(shown))
        .map((a) => a.canonical);
      expect(leaks, `puzzle ${puzzle.id}`).toEqual([]);
    }
  });

  it('uses the required low and high examples', () => {
    const score = (id: number, name: string) => SEED_PUZZLES[id - 1].answers.find((a) => a.canonical === name)?.score;
    expect(score(1, 'France')).toBeLessThanOrEqual(25);
    expect(score(2, 'Oxygen')).toBeLessThanOrEqual(25);
    expect(score(1, 'Liechtenstein')).toBeGreaterThanOrEqual(96);
    expect(score(2, 'Praseodymium')).toBeGreaterThanOrEqual(96);
  });

  it('includes required boundary members and excludes non-members', () => {
    const names = (id: number) => SEED_PUZZLES[id - 1].answers.map((a) => a.canonical);
    expect(names(1)).toEqual(expect.arrayContaining(['Russia', 'Holy See', 'United Kingdom', 'Czechia']));
    expect(names(1)).not.toEqual(expect.arrayContaining(['Turkey']));
    expect(names(1)).not.toContain('Cyprus');
    expect(names(1)).not.toContain('Kosovo');
    expect(names(3)).not.toContain('Washington, DC');
    expect(names(5)).toEqual(expect.arrayContaining(['Ceres', 'Pluto', 'Haumea', 'Makemake', 'Eris']));
    expect(Object.keys(PUZZLE_META)).toHaveLength(BANK_PUZZLES.length + ARCHIVE_IDS.length);
    expect(PUZZLE_META[1].note).toBe('Based on the UN statistical definition of Europe');
  });

  it('detects bad data', () => {
    const bad: DailyPuzzle[] = [
      {
        id: 1,
        date: '2026-01-01',
        prompt: 'x',
        answers: [
          { canonical: 'Alpha', aliases: ['The Beta'], score: 0 },
          { canonical: 'Beta', aliases: [], score: 101 },
          { canonical: 'Gamma', aliases: [], score: 10 },
          { canonical: 'Delta', aliases: [], score: 10 },
          { canonical: 'Epsilon', aliases: [], score: 10 },
        ],
      },
      { id: 1, date: '2026-01-01', prompt: 'y', answers: [] },
    ];
    const errors = validatePuzzles(bad, { 1: 6 }, [1]).join('\n');
    expect(errors).toMatch(/duplicate id/);
    expect(errors).toMatch(/duplicate date/);
    expect(errors).toMatch(/invalid score 0/);
    expect(errors).toMatch(/invalid score 101/);
    expect(errors).toMatch(/collides with Alpha/);
    expect(errors).toMatch(/expected 6 answers/);
    expect(errors).toMatch(/has no answers/);
    const noGold = { ...bad[0], id: 2, date: '2026-02-01', answers: bad[0].answers.map((a) => ({ ...a, score: 50 })) };
    const noGoldErrors = validatePuzzles([noGold], {}, [2]).join('\n');
    expect(noGoldErrors).toMatch(/100\+/);
    expect(noGoldErrors).toMatch(/below 75/);
  });
});
