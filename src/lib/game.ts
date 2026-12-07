import type { DailyPuzzle } from '../data/puzzles';
import { matchAnswer } from './matcher';
import { DIVE_LENGTH, METRES_PER_POINT } from './rules';
import { isGold } from './tiers';

export { DIVE_LENGTH } from './rules';

export const STANDARD_SECONDS = 25;
export const PREVIEW_MS = 3_000;
export const EXTRA_TIME_SECONDS = 60;
export const MIN_PROMPT_CEILING = 75;

export type PromptOutcome = 'hit' | 'miss' | 'timeout';

export interface PromptResult {
  puzzleId: number;
  outcome: PromptOutcome;
  input: string;
  score: number;
  answerIndex?: number;
  canonical?: string;
  corrected?: boolean;
  fact?: string;
}

export type DiveStatus = 'ready' | 'previewing' | 'answering' | 'reviewing' | 'complete';

export interface DiveState {
  puzzleIds: number[];
  results: PromptResult[];
  status: DiveStatus;
  startedAt: number | null;
  pausedAt?: number;
  seconds: number;
}

export interface AnswerCorrection {
  input: string;
  canonical: string;
}

export type AnswerOutcome =
  | { type: 'ignored' }
  | { type: 'correction'; correction: AnswerCorrection }
  | { type: 'hit'; result: PromptResult; gold: boolean }
  | { type: 'miss'; result: PromptResult; reason: 'unknown' | 'ambiguous' }
  | { type: 'timeout'; result: PromptResult };

export const newDive = (puzzleIds: number[]): DiveState => ({
  puzzleIds: puzzleIds.slice(0, DIVE_LENGTH),
  results: [],
  status: 'ready',
  startedAt: null,
  seconds: STANDARD_SECONDS,
});

export const diveScore = (dive: DiveState): number => dive.results.reduce((sum, r) => sum + r.score, 0);

export const depthMetres = (score: number): number => score * METRES_PER_POINT;

export const missCount = (dive: DiveState): number => dive.results.filter((r) => r.score === 0).length;

export const currentIndex = (dive: DiveState): number =>
  dive.status === 'reviewing' || dive.status === 'complete' ? dive.results.length - 1 : dive.results.length;

export const currentPuzzleId = (dive: DiveState): number | undefined => dive.puzzleIds[currentIndex(dive)];

export const remainingMs = (dive: DiveState, now: number): number =>
  dive.status === 'answering' && dive.startedAt !== null ? dive.startedAt + dive.seconds * 1000 - (dive.pausedAt ?? now) : 0;

export function pausePrompt(dive: DiveState, now: number): DiveState {
  if (dive.pausedAt !== undefined || dive.startedAt === null) return dive;
  if (dive.status !== 'previewing' && dive.status !== 'answering') return dive;
  if (now >= dive.startedAt + dive.seconds * 1000) return dive;
  return { ...dive, pausedAt: now };
}

export function resumePrompt(dive: DiveState, now: number): DiveState {
  if (dive.pausedAt === undefined || dive.startedAt === null) return dive;
  return { ...dive, startedAt: dive.startedAt + Math.max(0, now - dive.pausedAt), pausedAt: undefined };
}

export function startPrompt(dive: DiveState, now: number, seconds: number = STANDARD_SECONDS): DiveState {
  if (dive.status !== 'ready' && dive.status !== 'reviewing') return dive;
  if (dive.results.length >= dive.puzzleIds.length) return dive;
  return { ...dive, status: 'answering', startedAt: now, seconds };
}

export function queuePrompt(dive: DiveState, now: number, seconds: number = STANDARD_SECONDS): DiveState {
  const next = startPrompt(dive, now + PREVIEW_MS, seconds);
  return next === dive ? dive : { ...next, status: 'previewing' };
}

export function openPrompt(dive: DiveState, now: number): DiveState {
  if (dive.status !== 'previewing' || dive.pausedAt !== undefined || dive.startedAt === null || now < dive.startedAt) return dive;
  return { ...dive, status: 'answering' };
}

function settle(dive: DiveState, result: PromptResult): DiveState {
  const results = [...dive.results, result];
  return {
    ...dive,
    results,
    status: results.length >= dive.puzzleIds.length ? 'complete' : 'reviewing',
    startedAt: null,
  };
}

function evaluate(puzzle: DailyPuzzle, raw: string, confirmed?: string): Exclude<AnswerOutcome, { type: 'ignored' | 'timeout' }> | null {
  const match = matchAnswer(puzzle, raw);
  const input = raw.trim();
  if (match.kind === 'empty') return null;
  if (match.kind === 'exact' || match.kind === 'fuzzy') {
    const entry = puzzle.answers[match.answerIndex];
    if (match.kind === 'fuzzy' && entry.canonical !== confirmed) {
      return { type: 'correction', correction: { input, canonical: entry.canonical } };
    }
    const result: PromptResult = {
      puzzleId: puzzle.id,
      outcome: 'hit',
      input,
      score: entry.score,
      answerIndex: match.answerIndex,
      canonical: entry.canonical,
      corrected: match.kind === 'fuzzy',
      ...(entry.fact ? { fact: entry.fact } : {}),
    };
    return { type: 'hit', result, gold: isGold(entry.score) };
  }
  return {
    type: 'miss',
    result: { puzzleId: puzzle.id, outcome: 'miss', input, score: 0 },
    reason: match.kind === 'ambiguous' ? 'ambiguous' : 'unknown',
  };
}

export function submitAnswer(
  dive: DiveState,
  puzzle: DailyPuzzle,
  raw: string,
  now: number,
  confirmed?: string,
): { dive: DiveState; outcome: AnswerOutcome } {
  if (dive.status !== 'answering' || dive.pausedAt !== undefined || currentPuzzleId(dive) !== puzzle.id) return { dive, outcome: { type: 'ignored' } };
  if (remainingMs(dive, now) <= 0) return expirePrompt(dive, puzzle, now, '');
  const outcome = evaluate(puzzle, raw, confirmed);
  if (!outcome) return { dive, outcome: { type: 'ignored' } };
  return { dive: outcome.type === 'hit' ? settle(dive, outcome.result) : dive, outcome };
}

export function expirePrompt(
  dive: DiveState,
  puzzle: DailyPuzzle,
  now: number,
  pending: string,
): { dive: DiveState; outcome: AnswerOutcome } {
  if (dive.status !== 'answering' || dive.pausedAt !== undefined || currentPuzzleId(dive) !== puzzle.id || remainingMs(dive, now) > 0) {
    return { dive, outcome: { type: 'ignored' } };
  }
  const attempt = pending.trim() ? evaluate(puzzle, pending) : null;
  if (attempt && attempt.type === 'hit') return { dive: settle(dive, attempt.result), outcome: attempt };
  const result: PromptResult = { puzzleId: puzzle.id, outcome: 'timeout', input: pending.trim(), score: 0 };
  return { dive: settle(dive, result), outcome: { type: 'timeout', result } };
}
