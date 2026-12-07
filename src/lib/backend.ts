import type { DailyPuzzle } from '../data/puzzles';
import type { AnswerOutcome, DiveState } from './game';

export const hostedScoring = import.meta.env.VITE_ZILLION_API === '1';
export const staticArchive = !hostedScoring && import.meta.env.VITE_ZILLION_STATIC === '1';

async function request<T>(path: string, payload: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: signal ?? AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`Scoring service returned ${response.status}`);
  return response.json() as Promise<T>;
}

export function scoreWithServer(dive: DiveState, puzzleId: number, input: string, at: number, auto: boolean, signal: AbortSignal, confirmed?: string) {
  return request<{ dive: DiveState; outcome: AnswerOutcome }>('/api/score', { dive, puzzleId, input, at, auto, confirmed }, signal);
}

export function getReview(dive: DiveState, signal: AbortSignal) {
  return request<DailyPuzzle[]>('/api/review', { dive }, signal);
}
