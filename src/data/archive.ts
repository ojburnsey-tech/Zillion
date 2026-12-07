import data from './archive.json';
import type { DailyPuzzle, PuzzleMeta } from './puzzles';

type ArchiveRow = [
  id: number,
  date: string,
  dive: number,
  prompt: number,
  text: string,
  short: string,
  group: string,
  count: number,
  tiers: [number, number][],
];

interface ArchiveData {
  version: string;
  firstDate: string;
  lastDate: string;
  answers: number;
  questions: ArchiveRow[];
}

const archive = data as ArchiveData;

export const ARCHIVE_VERSION = archive.version;
export const ARCHIVE_FIRST_DATE = archive.firstDate;
export const ARCHIVE_LAST_DATE = archive.lastDate;
export const ARCHIVE_ANSWER_TOTAL = archive.answers;

export const ARCHIVE_PUZZLES: DailyPuzzle[] = archive.questions.map(([id, date, , , prompt, , , answerCount, tierCounts]) => ({
  id,
  date,
  prompt,
  answers: [],
  answerCount,
  tierCounts,
  rotationOnly: true,
}));

export const ARCHIVE_IDS: number[] = ARCHIVE_PUZZLES.map((puzzle) => puzzle.id);

export const ARCHIVE_META: Record<number, PuzzleMeta> = Object.fromEntries(
  archive.questions.map(([id, , , , , short, group]) => [id, { short, group }]),
);

const divesByDate = new Map<string, number[]>();
for (const [id, date] of archive.questions) {
  const ids = divesByDate.get(date) ?? [];
  ids.push(id);
  divesByDate.set(date, ids);
}

export const ARCHIVE_DATES: string[] = [...divesByDate.keys()].sort();

export const archiveDiveIds = (date: string): number[] | undefined => {
  const ids = divesByDate.get(date);
  return ids ? [...ids] : undefined;
};

const archiveIndex = new Map(ARCHIVE_PUZZLES.map((puzzle, index) => [puzzle.id, index]));

export const archivePosition = (id: number): number | undefined => archiveIndex.get(id);
