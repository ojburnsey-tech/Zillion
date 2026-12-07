import { getPuzzle, PUZZLES, type DailyPuzzle } from '../src/data/puzzles';
import { currentPuzzleId, DIVE_LENGTH, expirePrompt, submitAnswer } from '../src/lib/game';
import { normalize } from '../src/lib/normalize';
import { isConsistent, sanitizeDive } from '../src/lib/storage';
import { assets } from './static-assets';
import { referenceSummary } from './reference-summary';
import { archiveReady, archiveSummary, hydrateArchivePuzzle, installArchiveShard, isArchiveId, type CatalogBucket } from './archive-bank';

const json = (value: unknown, status = 200) => Response.json(value, {
  status,
  headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
});

const guardedNames: ReadonlySet<string> = new Set(
  PUZZLES.flatMap((puzzle) => puzzle.answers.flatMap(({ canonical, aliases }) => [canonical, ...aliases])).map(normalize).filter(Boolean),
);
const guardedPuzzles = new WeakMap<DailyPuzzle, DailyPuzzle>();

function withGuardNames(puzzle: DailyPuzzle): DailyPuzzle {
  const prior = guardedPuzzles.get(puzzle);
  if (prior) return prior;
  const guarded = { ...puzzle, guardNames: guardedNames };
  guardedPuzzles.set(puzzle, guarded);
  return guarded;
}

const answersFor = (id: number, bucket: CatalogBucket | undefined): DailyPuzzle | Promise<DailyPuzzle> | undefined =>
  isArchiveId(id) ? hydrateArchivePuzzle(id, bucket) : getPuzzle(id);

async function gameApi(request: Request, url: URL, bucket: CatalogBucket | undefined) {
  if (url.pathname === '/api/rules' && request.method === 'GET') {
    return json({ referenceSummary, dailyPrompts: DIVE_LENGTH, archive: { ...archiveSummary, ready: await archiveReady(bucket) } });
  }
  const shard = /^\/api\/catalog-install\/(\d+)$/.exec(url.pathname);
  if (shard && request.method === 'PUT') return installArchiveShard(bucket, Number(shard[1]), request);
  if (url.pathname !== '/api/score' && url.pathname !== '/api/review') return json({ error: 'Unknown route' }, 404);
  if (request.method !== 'POST') return json({ error: 'Use POST' }, 405);
  const origin = request.headers.get('Origin');
  if (origin && origin !== url.origin) return json({ error: 'Cross-origin request' }, 403);
  if (!request.headers.get('Content-Type')?.startsWith('application/json')) return json({ error: 'Expected JSON' }, 415);

  let incoming: unknown;
  try {
    const raw = await request.text();
    if (raw.length > 16_000) return json({ error: 'Request too large' }, 413);
    incoming = JSON.parse(raw);
  } catch {
    return json({ error: 'Invalid request body' }, 400);
  }
  if (typeof incoming !== 'object' || incoming === null) return json({ error: 'Invalid request body' }, 400);
  const payload = incoming as Record<string, unknown>;
  const dive = sanitizeDive(payload.dive);
  if (!dive || dive.puzzleIds.length !== DIVE_LENGTH || new Set(dive.puzzleIds).size !== DIVE_LENGTH || !isConsistent(dive, getPuzzle)) {
    return json({ error: 'Invalid dive' }, 400);
  }

  if (url.pathname === '/api/review') {
    if (dive.status !== 'complete') return json({ error: 'Finish the dive before reviewing' }, 409);
    const puzzles = await Promise.all(dive.puzzleIds.map((id) => answersFor(id, bucket)));
    const completed = new Map(puzzles.map((question) => [question?.id, question]));
    if (!isConsistent(dive, (id) => completed.get(id))) return json({ error: 'Invalid dive' }, 400);
    return json(puzzles);
  }

  const { puzzleId, at, input, auto, confirmed } = payload;
  if (typeof puzzleId !== 'number' || typeof at !== 'number' || !Number.isFinite(at) || typeof input !== 'string' || input.length > 240) {
    return json({ error: 'Invalid submission' }, 400);
  }
  if (confirmed !== undefined && (typeof confirmed !== 'string' || confirmed.length > 240)) {
    return json({ error: 'Invalid correction' }, 400);
  }
  if (currentPuzzleId(dive) !== puzzleId) return json({ error: 'Wrong prompt' }, 409);
  const puzzle = await answersFor(puzzleId, bucket);
  if (!puzzle) return json({ error: 'Wrong prompt' }, 409);
  const upcoming = dive.puzzleIds[dive.results.length + 1];
  if (upcoming !== undefined && isArchiveId(upcoming)) void hydrateArchivePuzzle(upcoming, bucket)?.catch(() => undefined);

  // The player clock supplies the submission time so network delays do not cost a round.
  const guarded = withGuardNames(puzzle);
  const graded = auto === true ? expirePrompt(dive, guarded, at, input) : submitAnswer(dive, guarded, input, at, confirmed);
  return json(graded);
}

export default {
  async fetch(request: Request, env?: { BUCKET?: CatalogBucket }) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      try {
        return await gameApi(request, url, env?.BUCKET);
      } catch {
        return json({ error: 'Question bank temporarily unavailable' }, 503);
      }
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, { status: 405 });
    const asset = assets.get(url.pathname === '/' ? '/index.html' : url.pathname);
    if (!asset) return new Response('Page not found', { status: 404 });
    let payload: string | Uint8Array | null = request.method === 'HEAD' ? null : Uint8Array.from(atob(asset.body), (byte) => byte.charCodeAt(0));
    if (url.pathname === '/' && payload instanceof Uint8Array) {
      const isReady = await archiveReady(env?.BUCKET).catch(() => false);
      if (isReady) payload = new TextDecoder().decode(payload).replace('name="zillion-bank" content="loading"', 'name="zillion-bank" content="ready"');
    }
    return new Response(payload, {
      headers: {
        'Content-Type': asset.type,
        'Cache-Control': url.pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  },
};
