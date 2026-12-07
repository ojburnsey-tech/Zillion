import { ARCHIVE_ANSWER_TOTAL, ARCHIVE_FIRST_DATE, ARCHIVE_IDS, ARCHIVE_LAST_DATE, ARCHIVE_VERSION, archivePosition } from '../src/data/archive';
import { getPuzzle, type DailyPuzzle } from '../src/data/puzzles';
import { buildArchiveAnswers, type StoredAnswer } from '../src/lib/archiveAnswers';
import plan from './question-bank/shards.json';

interface ShardObject {
  body: ReadableStream<Uint8Array>;
}

export interface CatalogBucket {
  head(key: string): Promise<{ size: number } | null>;
  get(key: string, options: { range: { offset: number; length: number } }): Promise<ShardObject | null>;
  put(key: string, body: ReadableStream | string, options?: { sha256?: string }): Promise<unknown>;
}

const CACHE_ANSWER_LIMIT = 400_000;
const cachedPuzzles = new Map<number, Promise<DailyPuzzle>>();
const cachedSizes = new Map<number, number>();
let ready = false;

export const archiveSummary = {
  version: ARCHIVE_VERSION,
  questions: ARCHIVE_IDS.length,
  dives: ARCHIVE_IDS.length / 7,
  answers: ARCHIVE_ANSWER_TOTAL,
  firstDate: ARCHIVE_FIRST_DATE,
  lastDate: ARCHIVE_LAST_DATE,
};

export const isArchiveId = (id: number): boolean => archivePosition(id) !== undefined;

export async function archiveReady(bucket: CatalogBucket | undefined): Promise<boolean> {
  if (!bucket) return false;
  if (!ready) ready = Boolean(await bucket.head(plan.readyKey));
  return ready;
}

export async function installArchiveShard(bucket: CatalogBucket | undefined, number: number, request: Request): Promise<Response> {
  if (!bucket) return Response.json({ error: 'Question storage is unavailable' }, { status: 503 });
  const shard = plan.shards[number];
  if (!shard) return Response.json({ error: 'Unknown question file' }, { status: 404 });
  const existing = await bucket.head(shard.key);
  if (!existing) {
    if (!request.body || Number(request.headers.get('Content-Length')) !== shard.size) {
      return Response.json({ error: 'Unexpected question file size' }, { status: 400 });
    }
    try {
      await bucket.put(shard.key, request.body, { sha256: shard.sha256 });
    } catch {
      return Response.json({ error: 'Question file failed checksum verification' }, { status: 400 });
    }
  }
  const parts = await Promise.all(plan.shards.map((item) => bucket.head(item.key)));
  if (parts.every((item, index) => item?.size === plan.shards[index].size)) {
    await bucket.put(plan.readyKey, 'ready');
    ready = true;
  }
  return Response.json({ installed: number, of: plan.shards.length, ready });
}

function remember(id: number, size: number) {
  cachedSizes.set(id, size);
  let total = [...cachedSizes.values()].reduce((sum, count) => sum + count, 0);
  for (const key of cachedPuzzles.keys()) {
    if (total <= CACHE_ANSWER_LIMIT || key === id) break;
    total -= cachedSizes.get(key) ?? 0;
    cachedPuzzles.delete(key);
    cachedSizes.delete(key);
  }
}

export function hydrateArchivePuzzle(id: number, bucket: CatalogBucket | undefined): Promise<DailyPuzzle> | undefined {
  const index = archivePosition(id);
  const meta = getPuzzle(id);
  if (index === undefined || !meta || !bucket) return;
  const existing = cachedPuzzles.get(id);
  if (existing) {
    cachedPuzzles.delete(id);
    cachedPuzzles.set(id, existing);
    return existing;
  }

  const pending = (async () => {
    const [shard, offset, length] = plan.offsets[index];
    const response = await bucket.get(plan.shards[shard].key, { range: { offset, length } });
    if (!response) throw new Error('Question bank not ready');
    const rows = await new Response((response.body as ReadableStream<BufferSource>).pipeThrough(new DecompressionStream('gzip'))).json() as StoredAnswer[];
    const answers = buildArchiveAnswers(meta.prompt, rows);
    remember(id, answers.length);
    return { ...meta, answers, strictFuzzy: true };
  })();
  cachedPuzzles.set(id, pending);
  void pending.catch(() => {
    if (cachedPuzzles.get(id) === pending) {
      cachedPuzzles.delete(id);
      cachedSizes.delete(id);
    }
  });
  return pending;
}
