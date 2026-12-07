import { archivePosition } from '../data/archive';
import { getPuzzle, registerPuzzle, type DailyPuzzle } from '../data/puzzles';
import { buildArchiveAnswers, rowsFromStaticFile, type StaticAnswerFile } from './archiveAnswers';

const pending = new Map<number, Promise<DailyPuzzle>>();
const packs = new Map<number, Promise<Record<string, StaticAnswerFile>>>();
let packIndex: Promise<Record<string, number>> | null = null;

async function fetchJson<T>(path: string): Promise<T> {
  const response = await fetch(new URL(path, document.baseURI));
  if (!response.ok) throw new Error(`${path} returned ${response.status}`);
  return response.json() as Promise<T>;
}

function remembered<K, V>(cache: Map<K, Promise<V>>, key: K, load: () => Promise<V>): Promise<V> {
  const existing = cache.get(key);
  if (existing) return existing;
  const request = load();
  cache.set(key, request);
  void request.catch(() => {
    if (cache.get(key) === request) cache.delete(key);
  });
  return request;
}

async function answerFile(id: number): Promise<StaticAnswerFile> {
  packIndex ??= fetchJson<Record<string, number>>('bank/index.json').catch((error) => {
    packIndex = null;
    throw error;
  });
  const pack = (await packIndex)[id];
  if (pack === undefined) throw new Error(`No answers for prompt ${id}`);
  const files = await remembered(packs, pack, () => fetchJson<Record<string, StaticAnswerFile>>(`bank/p${pack}.json`));
  return files[id];
}

export const isLoaded = (id: number): boolean => archivePosition(id) === undefined || (getPuzzle(id)?.answers.length ?? 0) > 0;

export function loadArchivePuzzle(id: number): Promise<DailyPuzzle> | undefined {
  if (archivePosition(id) === undefined) return;
  return remembered(pending, id, async () => {
    const meta = getPuzzle(id);
    if (!meta) throw new Error('Unknown prompt');
    if (meta.answers.length > 0) return meta;
    const file = await answerFile(id);
    const puzzle: DailyPuzzle = { ...meta, answers: buildArchiveAnswers(meta.prompt, rowsFromStaticFile(file)), strictFuzzy: true };
    registerPuzzle(puzzle);
    return puzzle;
  });
}
