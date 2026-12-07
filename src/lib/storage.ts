import { getPuzzle } from '../data/puzzles';
import { ACTIVE_POOL_IDS } from './dates';
import { diveScore, missCount, newDive, type DiveState, type PromptOutcome, type PromptResult } from './game';
import { isGold } from './tiers';

export const STORAGE_VERSION = 2;
export const KEYS = {
  progress: 'zillion.v2.progress',
  results: 'zillion.v2.results',
  settings: 'zillion.v2.settings',
} as const;

const MAX_DAILY_DIVES_KEPT = 30;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface DailyResult {
  date: string;
  puzzleIds: number[];
  score: number;
  slotScores: number[];
  misses: number;
  goldCount: number;
}

export interface ProgressData {
  daily: Record<string, DiveState>;
  practice: DiveState | null;
  practiceSeen?: number[];
  resetBackup?: { date: string; dive: DiveState };
}

export interface Settings {
  muted: boolean;
  extraTime: boolean;
  reduceMotion: boolean;
}

export type ResultsData = Record<string, DailyResult>;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);
const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;
const OUTCOMES: PromptOutcome[] = ['hit', 'miss', 'timeout'];
const STATUSES: DiveState['status'][] = ['ready', 'previewing', 'answering', 'reviewing', 'complete'];

function sanitizePromptResult(v: unknown): PromptResult | null {
  if (!isRecord(v) || !isInt(v.puzzleId) || !OUTCOMES.includes(v.outcome as PromptOutcome)) return null;
  if (typeof v.input !== 'string' || !isInt(v.score)) return null;
  const result: PromptResult = { puzzleId: v.puzzleId, outcome: v.outcome as PromptOutcome, input: v.input, score: v.score };
  if (result.outcome === 'hit') {
    if (!isInt(v.answerIndex) || typeof v.canonical !== 'string') return null;
    result.answerIndex = v.answerIndex;
    result.canonical = v.canonical;
    result.corrected = v.corrected === true;
    if (typeof v.fact === 'string' && v.fact.length <= 400) result.fact = v.fact;
  }
  return result;
}

export function sanitizeDive(v: unknown): DiveState | null {
  if (!isRecord(v) || !Array.isArray(v.puzzleIds) || !v.puzzleIds.every(isInt) || !Array.isArray(v.results)) return null;
  if (!STATUSES.includes(v.status as DiveState['status']) || !isInt(v.seconds) || v.seconds <= 0) return null;
  if (v.puzzleIds.length === 0 || v.results.length > v.puzzleIds.length) return null;
  const results = v.results.map(sanitizePromptResult);
  if (results.some((r) => r === null)) return null;
  const startedAt = typeof v.startedAt === 'number' && Number.isFinite(v.startedAt) ? v.startedAt : null;
  const status = v.status as DiveState['status'];
  const active = status === 'previewing' || status === 'answering';
  if (active && (startedAt === null || results.length === v.puzzleIds.length)) return null;
  if (status === 'complete' && results.length !== v.puzzleIds.length) return null;
  return {
    puzzleIds: v.puzzleIds as number[],
    results: results as PromptResult[],
    status,
    startedAt: active ? startedAt : null,
    pausedAt: active && isInt(v.pausedAt) && v.pausedAt > 0 ? v.pausedAt : undefined,
    seconds: v.seconds,
  };
}

export function sanitizeProgress(v: unknown): ProgressData {
  const out: ProgressData = { daily: {}, practice: null };
  if (!isRecord(v)) return out;
  if (isRecord(v.daily)) {
    for (const [key, value] of Object.entries(v.daily)) {
      const dive = sanitizeDive(value);
      if (dive && DATE_KEY.test(key)) out.daily[key] = dive;
    }
  }
  out.practice = sanitizeDive(v.practice);
  if (Array.isArray(v.practiceSeen)) {
    const available = new Set(ACTIVE_POOL_IDS);
    out.practiceSeen = [...new Set(v.practiceSeen.filter((id) => isInt(id) && available.has(id)))];
  }
  const backup = v.resetBackup;
  if (isRecord(backup) && typeof backup.date === 'string' && DATE_KEY.test(backup.date)) {
    const saved = sanitizeDive(backup.dive);
    if (saved) out.resetBackup = { date: backup.date, dive: saved };
  }
  return out;
}

function sanitizeResult(v: unknown): DailyResult | null {
  if (!isRecord(v) || typeof v.date !== 'string' || !DATE_KEY.test(v.date) || !isInt(v.score)) return null;
  if (!Array.isArray(v.puzzleIds) || !v.puzzleIds.every(isInt)) return null;
  if (!Array.isArray(v.slotScores) || !v.slotScores.every(isInt) || !isInt(v.misses) || !isInt(v.goldCount)) return null;
  return {
    date: v.date,
    puzzleIds: v.puzzleIds as number[],
    score: v.score,
    slotScores: v.slotScores as number[],
    misses: v.misses,
    goldCount: v.goldCount,
  };
}

export function sanitizeResults(v: unknown): ResultsData {
  const out: ResultsData = {};
  if (!isRecord(v)) return out;
  for (const [key, value] of Object.entries(v)) {
    const result = sanitizeResult(value);
    if (result && result.date === key) out[key] = result;
  }
  return out;
}

export const sanitizeSettings = (v: unknown): Settings => ({
  muted: isRecord(v) && v.muted === true,
  extraTime: isRecord(v) && v.extraTime === true,
  reduceMotion: isRecord(v) && v.reduceMotion === true,
});

export function memoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
  };
}

export function detectStorage(): { storage: StorageLike; persistent: boolean } {
  try {
    const ls = globalThis.localStorage;
    const probe = 'zillion.probe';
    ls.setItem(probe, '1');
    ls.removeItem(probe);
    return { storage: ls, persistent: true };
  } catch {
    return { storage: memoryStorage(), persistent: false };
  }
}

export interface Store {
  persistent: boolean;
  loadProgress(): ProgressData;
  saveProgress(data: ProgressData): boolean;
  loadResults(): ResultsData;
  saveResults(data: ResultsData): boolean;
  loadSettings(): Settings;
  saveSettings(data: Settings): boolean;
}

export function createStore(source?: { storage: StorageLike; persistent: boolean }): Store {
  const { storage, persistent } = source ?? detectStorage();

  const read = <T,>(key: string, sanitize: (v: unknown) => T): T => {
    try {
      const raw = storage.getItem(key);
      if (!raw) return sanitize(undefined);
      const parsed: unknown = JSON.parse(raw);
      if (!isRecord(parsed) || parsed.version !== STORAGE_VERSION) return sanitize(undefined);
      return sanitize(parsed.data);
    } catch {
      return sanitize(undefined);
    }
  };

  const write = <T,>(key: string, data: T): boolean => {
    try {
      storage.setItem(key, JSON.stringify({ version: STORAGE_VERSION, data }));
      return true;
    } catch {
      return false;
    }
  };

  return {
    persistent,
    loadProgress: () => read(KEYS.progress, sanitizeProgress),
    saveProgress: (data) => write(KEYS.progress, pruneProgress(data)),
    loadResults: () => read(KEYS.results, sanitizeResults),
    saveResults: (data) => write(KEYS.results, data),
    loadSettings: () => read(KEYS.settings, sanitizeSettings),
    saveSettings: (data) => write(KEYS.settings, data),
  };
}

export function pruneProgress(data: ProgressData): ProgressData {
  const keys = Object.keys(data.daily).sort();
  if (keys.length <= MAX_DAILY_DIVES_KEPT) return data;
  const keep = new Set(keys.slice(-MAX_DAILY_DIVES_KEPT));
  return { ...data, daily: Object.fromEntries(Object.entries(data.daily).filter(([k]) => keep.has(k))) };
}

export function isConsistent(dive: DiveState, lookup = getPuzzle): boolean {
  return (
    dive.puzzleIds.every((id) => lookup(id) !== undefined) &&
    dive.results.every((r, i) => {
      if (r.puzzleId !== dive.puzzleIds[i]) return false;
      if (r.outcome !== 'hit') return r.score === 0;
      const puzzle = lookup(r.puzzleId);
      if (!puzzle || !r.canonical || r.answerIndex === undefined) return false;
      if (puzzle.answers.length === 0) return r.answerIndex >= 0 && r.answerIndex < (puzzle.answerCount ?? 0);
      return puzzle.answers[r.answerIndex]?.canonical === r.canonical;
    })
  );
}

const sameIds = (a: number[], b: number[]) => a.length === b.length && a.every((id, i) => id === b[i]);

export function diveFor(stored: DiveState | null | undefined, puzzleIds: number[], fallbackIds = puzzleIds): DiveState {
  if (!stored || !sameIds(stored.puzzleIds, puzzleIds) || !isConsistent(stored)) return newDive(fallbackIds);
  return {
    ...stored,
    results: stored.results.map((r) =>
      r.outcome === 'hit' ? { ...r, score: getPuzzle(r.puzzleId)?.answers[r.answerIndex!]?.score ?? r.score } : r,
    ),
  };
}

export function buildResult(date: string, dive: DiveState): DailyResult | null {
  if (dive.status !== 'complete') return null;
  return {
    date,
    puzzleIds: dive.puzzleIds,
    score: diveScore(dive),
    slotScores: dive.results.map((r) => r.score),
    misses: missCount(dive),
    goldCount: dive.results.filter((r) => r.outcome === 'hit' && isGold(r.score)).length,
  };
}

export function recordDailyResult(results: ResultsData, date: string, dive: DiveState): ResultsData {
  const existing = results[date];
  if (existing && existing.puzzleIds.length >= dive.puzzleIds.length) return results;
  const result = buildResult(date, dive);
  return result ? { ...results, [date]: result } : results;
}
