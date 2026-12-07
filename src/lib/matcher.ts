import type { DailyPuzzle } from '../data/puzzles';
import { isShortCode, letterCount, normalize, wordCount } from './normalize';

interface IndexedName {
  normalized: string;
  compact: string;
  words: number;
  answerIndex: number;
  canonical: boolean;
  fuzzyEligible: boolean;
}

interface PuzzleIndex {
  exact: Map<string, number>;
  compact: Map<string, number>;
  names: IndexedName[];
}

export type MatchResult =
  | { kind: 'empty' }
  | { kind: 'exact'; answerIndex: number }
  | { kind: 'fuzzy'; answerIndex: number; distance: number }
  | { kind: 'ambiguous'; answerIndices: number[] }
  | { kind: 'none' };

const HONORIFIC = /^(?:king|queen|prince|princess|lord|lady|saint|st|sir|dame|doctor|dr|general) /;

interface Candidate {
  answerIndex: number;
  distance: number;
  canonical: boolean;
  form: string;
}

function tieRank(candidate: Candidate, typed: string): number {
  const length = candidate.form.length > typed.length ? 2 : candidate.form.length === typed.length ? 1 : 0;
  return (candidate.canonical ? 8 : 0) + (candidate.form[0] === typed[0] ? 4 : 0) + length;
}

const indexCache = new WeakMap<DailyPuzzle, PuzzleIndex>();

export function buildIndex(puzzle: DailyPuzzle): PuzzleIndex {
  const cached = indexCache.get(puzzle);
  if (cached) return cached;
  const exact = new Map<string, number>();
  const compact = new Map<string, number>();
  const names: IndexedName[] = [];
  puzzle.answers.forEach((answer, answerIndex) => {
    const forms = [
      { text: answer.canonical, fuzzyEligible: true, canonical: true },
      ...answer.aliases.map((alias) => ({ text: alias, fuzzyEligible: !isShortCode(alias), canonical: false })),
    ];
    for (const form of forms) {
      const normalized = normalize(form.text);
      if (!normalized) continue;
      if (!exact.has(normalized)) exact.set(normalized, answerIndex);
      const joined = normalized.replace(/ /g, '');
      if (!compact.has(joined)) compact.set(joined, answerIndex);
      names.push({ normalized, compact: joined, words: wordCount(normalized), answerIndex, canonical: form.canonical, fuzzyEligible: form.fuzzyEligible });
    }
  });
  const index = { exact, compact, names };
  indexCache.set(puzzle, index);
  return index;
}

export function allowedEdits(letters: number): number {
  if (letters <= 4) return 0;
  if (letters <= 8) return 1;
  return 2;
}

export function damerauLevenshtein(a: string, b: string, limit = Number.POSITIVE_INFINITY): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  const rows = a.length + 1;
  const cols = b.length + 1;
  const d: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
  for (let i = 0; i < rows; i++) d[i][0] = i;
  for (let j = 0; j < cols; j++) d[0][j] = j;
  for (let i = 1; i < rows; i++) {
    let rowMin = Number.POSITIVE_INFINITY;
    for (let j = 1; j < cols; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let value = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        value = Math.min(value, d[i - 2][j - 2] + 1);
      }
      d[i][j] = value;
      if (value < rowMin) rowMin = value;
    }
    if (rowMin > limit) return limit + 1;
  }
  return d[rows - 1][cols - 1];
}

export function matchAnswer(puzzle: DailyPuzzle, raw: string): MatchResult {
  const normalized = normalize(raw);
  if (!normalized) return { kind: 'empty' };
  const index = buildIndex(puzzle);
  const exactHit = index.exact.get(normalized);
  if (exactHit !== undefined) return { kind: 'exact', answerIndex: exactHit };
  const compactHit = index.compact.get(normalized.replace(/ /g, ''));
  if (compactHit !== undefined) return { kind: 'fuzzy', answerIndex: compactHit, distance: 1 };
  // A real name that belongs outside this prompt should never turn into a different answer.
  if (puzzle.guardNames?.has(normalized)) return { kind: 'none' };

  const letters = letterCount(normalized);
  if (allowedEdits(letters + 1) === 0) return { kind: 'none' };

  const typed = normalized.replace(/ /g, '');
  const words = wordCount(normalized);
  const bestByAnswer = new Map<number, Candidate>();
  for (const name of index.names) {
    const fair = allowedEdits(Math.max(letters, name.compact.length));
    const allowed = name.words === words ? fair : Math.min(fair, 1);
    if (allowed === 0) continue;
    if (!name.fuzzyEligible || Math.abs(typed.length - name.compact.length) > allowed) continue;
    const distance = damerauLevenshtein(typed, name.compact, allowed);
    if (distance > allowed) continue;
    const previous = bestByAnswer.get(name.answerIndex);
    const candidate = { answerIndex: name.answerIndex, distance, canonical: name.canonical, form: name.compact };
    if (!previous || distance < previous.distance || (distance === previous.distance && name.canonical && !previous.canonical)) {
      bestByAnswer.set(name.answerIndex, candidate);
    }
  }
  if (bestByAnswer.size === 0) {
    // A surname or given name can stand for a titled answer only when the remainder matches exactly.
    const titled = puzzle.answers.flatMap(({ canonical }, answerIndex) => {
      const fullName = normalize(canonical);
      return fullName !== normalized && fullName.replace(HONORIFIC, '') === normalized ? [answerIndex] : [];
    });
    if (titled.length > 1) return { kind: 'ambiguous', answerIndices: titled };
    if (titled.length === 1) return { kind: 'fuzzy', answerIndex: titled[0], distance: 1 };
    return { kind: 'none' };
  }

  const best = Math.min(...[...bestByAnswer.values()].map((c) => c.distance));
  const ranked = [...bestByAnswer.values()]
    .filter((c) => c.distance === best)
    .map((c) => ({ ...c, rank: tieRank(c, typed) }))
    .sort((a, b) => b.rank - a.rank || a.answerIndex - b.answerIndex);
  const top = ranked.filter((c) => c.rank === ranked[0].rank);
  if (top.length > 1) return { kind: 'ambiguous', answerIndices: top.map((c) => c.answerIndex).sort((x, y) => x - y) };
  return { kind: 'fuzzy', answerIndex: top[0].answerIndex, distance: best };
}
