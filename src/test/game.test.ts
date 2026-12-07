import { describe, expect, it } from 'vitest';
import { getPuzzle } from '../data/puzzles';
import {
  currentPuzzleId,
  depthMetres,
  diveScore,
  expirePrompt,
  missCount,
  newDive,
  remainingMs,
  startPrompt,
  submitAnswer,
  type DiveState,
} from '../lib/game';

const IDS = [5, 1, 2, 4, 3, 24, 25];
const T0 = 1_000_000;

const puzzleAt = (dive: DiveState) => getPuzzle(currentPuzzleId(dive)!)!;

function answer(dive: DiveState, raw: string, at: number) {
  return submitAnswer(dive, puzzleAt(dive), raw, at);
}

function playAll(raws: string[]) {
  let dive = newDive(IDS);
  let t = T0;
  for (const raw of raws) {
    dive = startPrompt(dive, t, 30);
    dive = answer(dive, raw, t + 5_000).dive;
    t += 60_000;
  }
  return dive;
}

describe('dive flow', () => {
  it('reveals nothing and runs no clock before the dive starts', () => {
    const dive = newDive(IDS);
    expect(dive.status).toBe('ready');
    expect(remainingMs(dive, T0)).toBe(0);
    expect(answer(dive, 'Mars', T0).outcome).toEqual({ type: 'ignored' });
  });

  it('scores one answer per prompt and moves to review', () => {
    const started = startPrompt(newDive(IDS), T0, 30);
    expect(started.status).toBe('answering');
    expect(remainingMs(started, T0 + 10_000)).toBe(20_000);
    const { dive, outcome } = answer(started, 'Haumea', T0 + 4_000);
    expect(outcome).toMatchObject({ type: 'hit', gold: true });
    expect(dive.status).toBe('reviewing');
    expect(dive.results[0]).toMatchObject({ canonical: 'Haumea', score: 100, corrected: false });
    expect(answer(dive, 'Eris', T0 + 5_000).outcome).toEqual({ type: 'ignored' });
  });

  it('offers a typo correction without awarding points until it is confirmed', () => {
    const started = startPrompt(newDive(IDS), T0, 30);
    const puzzle = puzzleAt(started);
    const near = answer(started, 'Makemkae', T0 + 1_000);
    expect(near.outcome).toEqual({ type: 'correction', correction: { input: 'Makemkae', canonical: 'Makemake' } });
    expect(near.dive).toBe(started);
    expect(diveScore(near.dive)).toBe(0);
    expect(submitAnswer(started, puzzle, 'Makemkae', T0 + 2_000, 'Haumea').outcome.type).toBe('correction');
    const { dive } = submitAnswer(started, puzzle, 'Makemkae', T0 + 3_000, 'Makemake');
    expect(dive.results[0]).toMatchObject({ canonical: 'Makemake', corrected: true, input: 'Makemkae' });
    expect(expirePrompt(started, puzzle, T0 + 30_000, 'Makemkae').outcome.type).toBe('timeout');
  });

  it('lets players retry misses without changing the prompt, result or deadline', () => {
    const started = startPrompt(newDive(IDS), T0);
    const wrong = answer(started, 'Moon', T0 + 1_000);
    expect(wrong.outcome).toMatchObject({ type: 'miss', reason: 'unknown' });
    expect(wrong.dive).toBe(started);
    expect(wrong.dive.results).toEqual([]);
    const secondWrong = answer(wrong.dive, 'Sol', T0 + 18_000);
    expect(secondWrong.dive).toBe(started);
    expect(remainingMs(secondWrong.dive, T0 + 18_000)).toBe(7_000);
    const correct = answer(secondWrong.dive, 'Haumea', T0 + 24_000);
    expect(correct.outcome.type).toBe('hit');
    expect(correct.dive.results).toHaveLength(1);
    expect(missCount(correct.dive)).toBe(0);
    const elements = startPrompt(newDive([2, 1, 3, 4, 5]), T0);
    const tie = answer(elements, 'Crium', T0 + 1_000);
    expect(tie.outcome).toMatchObject({ type: 'miss', reason: 'ambiguous' });
    expect(tie.dive).toBe(elements);
  });

  it('ignores blank and punctuation-only input without using the prompt', () => {
    const started = startPrompt(newDive(IDS), T0, 30);
    for (const raw of ['', '   ', '?!']) {
      const r = answer(started, raw, T0 + 1_000);
      expect(r.outcome).toEqual({ type: 'ignored' });
      expect(r.dive).toBe(started);
    }
  });

  it('completes after seven perfect answers at the 7,000 m floor', () => {
    const dive = playAll(['Haumea', 'Liechtenstein', 'Praseodymium', 'Goat', 'Delaware', 'Sao Tome', 'Reticulum']);
    expect(dive.status).toBe('complete');
    expect(dive.results).toHaveLength(7);
    expect(diveScore(dive)).toBe(700);
    expect(depthMetres(diveScore(dive))).toBe(7000);
    expect(missCount(dive)).toBe(0);
    expect(startPrompt(dive, T0, 30)).toBe(dive);
  });
});

describe('timer', () => {
  it('times out with no answer', () => {
    const started = startPrompt(newDive(IDS), T0, 30);
    expect(expirePrompt(started, puzzleAt(started), T0 + 29_000, '').outcome).toEqual({ type: 'ignored' });
    const { dive, outcome } = expirePrompt(started, puzzleAt(started), T0 + 30_000, '');
    expect(outcome.type).toBe('timeout');
    expect(dive.results[0]).toMatchObject({ outcome: 'timeout', score: 0 });
  });

  it('counts a correct answer typed when time runs out', () => {
    const started = startPrompt(newDive(IDS), T0, 30);
    const { outcome } = expirePrompt(started, puzzleAt(started), T0 + 30_000, 'Ceres');
    expect(outcome).toMatchObject({ type: 'hit', result: { canonical: 'Ceres', score: 85 } });
  });

  it('turns a wrong typed answer at the buzzer into a timeout', () => {
    const started = startPrompt(newDive(IDS), T0, 30);
    const { dive } = expirePrompt(started, puzzleAt(started), T0 + 30_000, 'Moon');
    expect(dive.results[0]).toMatchObject({ outcome: 'timeout', input: 'Moon', score: 0 });
  });

  it('rejects submissions at or after the deadline', () => {
    const started = startPrompt(newDive(IDS), T0, 30);
    expect(answer(started, 'Haumea', T0 + 29_999).outcome.type).toBe('hit');
    expect(answer(started, 'Haumea', T0 + 30_000).outcome.type).toBe('timeout');
    expect(answer(started, 'Haumea', T0 + 40_000).outcome.type).toBe('timeout');
  });

  it('supports extra time', () => {
    const started = startPrompt(newDive(IDS), T0, 60);
    expect(remainingMs(started, T0 + 45_000)).toBe(15_000);
  });
});
