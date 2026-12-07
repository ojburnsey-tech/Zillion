import { ARCHIVE_DATES, ARCHIVE_FIRST_DATE, ARCHIVE_IDS, ARCHIVE_LAST_DATE, archiveDiveIds } from '../data/archive';
import { ORIGINAL_POOL_IDS, POOL_IDS, PUZZLES, PUZZLE_META, type DailyPuzzle } from '../data/puzzles';
import { hostedScoring, staticArchive } from './backend';
import { DIVE_LENGTH } from './game';

export const EPOCH_DATE = '2026-01-01';
const DAY_MS = 86_400_000;

const pad = (n: number): string => String(n).padStart(2, '0');

const easternCalendar = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/New_York',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function dailyDateKey(date: Date = new Date()): string {
  const parts = Object.fromEntries(easternCalendar.formatToParts(date).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

const keyToUtc = (key: string): number => {
  const [y, m, d] = key.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};

export const daysBetween = (fromKey: string, toKey: string): number =>
  Math.round((keyToUtc(toKey) - keyToUtc(fromKey)) / DAY_MS);

export const addDays = (key: string, days: number): string => {
  const date = new Date(keyToUtc(key) + days * DAY_MS);
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
};

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seededShuffle<T>(items: T[], seed: number): T[] {
  const rand = mulberry32(seed);
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export const archiveMode = hostedScoring || staticArchive;
export const ACTIVE_POOL_IDS: number[] = archiveMode ? ARCHIVE_IDS : POOL_IDS;

const DAILY_SALT = 0x5a11;
const ARCHIVE_ROTATION_SALT = 0x2b1d;
const GENERAL_BANK_START = '2026-12-07';
const dailyRounds: number[][] = [];
let dailyHistory: number[] = [];

export function pickDive(seed: number, poolIds: number[] = POOL_IDS, forced: number[] = []): number[] {
  const rest = seededShuffle(
    poolIds.filter((id) => !forced.includes(id)),
    seed,
  );
  return [...forced, ...rest].slice(0, DIVE_LENGTH);
}

function buildArchiveRotation(): string[] {
  const order = seededShuffle(ARCHIVE_DATES, ARCHIVE_ROTATION_SALT);
  if (order.length > 1 && order[0] === ARCHIVE_LAST_DATE) order.push(order.shift()!);
  return order;
}

let archiveRotation: string[] | null = null;

export function archiveDiveForDate(key: string): number[] {
  const own = archiveDiveIds(key);
  if (own) return own;
  archiveRotation ??= buildArchiveRotation();
  const size = archiveRotation.length;
  const step = key > ARCHIVE_LAST_DATE ? daysBetween(ARCHIVE_LAST_DATE, key) - 1 : daysBetween(key, ARCHIVE_FIRST_DATE) - 1;
  return archiveDiveIds(archiveRotation[((step % size) + size) % size]) ?? [];
}

export function diveForDate(key: string, puzzles: DailyPuzzle[] = PUZZLES, poolIds: number[] = POOL_IDS): number[] {
  if (archiveMode && puzzles === PUZZLES && poolIds === POOL_IDS) return archiveDiveForDate(key);
  const forced = puzzles
    .filter((p) => !p.rotationOnly && p.date === key && (p.answerCount ?? p.answers.length) >= 30)
    .map((p) => p.id);
  const seed = daysBetween(EPOCH_DATE, key) * 7919 + DAILY_SALT;
  if (poolIds !== POOL_IDS) return pickDive(seed, poolIds, forced);
  if (key < GENERAL_BANK_START) return pickDive(seed, ORIGINAL_POOL_IDS, forced);
  if (forced.length > 0 || puzzles !== PUZZLES) return pickVariedDive(seed, forced);

  const day = daysBetween(GENERAL_BANK_START, key);
  while (dailyRounds.length <= day) {
    const index = dailyRounds.length;
    const previous = dailyRounds.at(-1) ?? diveForDate(addDays(GENERAL_BANK_START, -1));
    const round = drawQuestionRound(seed - (day - index) * 7919, dailyHistory, previous);
    dailyHistory = round.seen;
    dailyRounds.push(round.ids);
  }
  return [...dailyRounds[day]];
}

const groupFor = (id: number) => {
  const group = PUZZLE_META[id]?.group;
  return group === 'football' ? 'sport' : group ?? 'general';
};

function fillRound(ids: number[], candidates: number[], limit: number): void {
  const counts = new Map<string, number>();
  for (const id of ids) {
    const group = groupFor(id);
    counts.set(group, (counts.get(group) ?? 0) + 1);
  }
  for (const id of candidates) {
    if (ids.length === DIVE_LENGTH) break;
    if (ids.includes(id)) continue;
    const group = groupFor(id);
    const count = counts.get(group) ?? 0;
    if (count >= limit) continue;
    counts.set(group, count + 1);
    ids.push(id);
  }
}

export function pickVariedDive(seed: number, forced: number[] = []): number[] {
  const picked = forced.slice(0, DIVE_LENGTH);
  const candidates = seededShuffle(POOL_IDS, seed);
  fillRound(picked, candidates, 1);
  fillRound(picked, candidates, 2);
  return picked;
}

export function drawQuestionRound(
  seed: number,
  history: readonly number[] = [],
  recent: readonly number[] = [],
  poolIds: readonly number[] = ACTIVE_POOL_IDS,
) {
  const pool = seededShuffle([...poolIds], seed);
  const available = new Set(poolIds);
  const visited = new Set(history.filter((id) => available.has(id)));
  const avoid = new Set(recent);
  const remaining = pool.filter((id) => !visited.has(id));
  const inventory = new Map<string, number>();
  for (const id of remaining) {
    const group = groupFor(id);
    inventory.set(group, (inventory.get(group) ?? 0) + 1);
  }
  // Use more of the larger categories early, so they don't crowd out the last few dives.
  remaining.sort((a, b) => inventory.get(groupFor(b))! - inventory.get(groupFor(a))!);
  const preferred = remaining.filter((id) => !avoid.has(id));
  const ids: number[] = [];

  const laterRounds = Math.ceil(remaining.length / DIVE_LENGTH) - 1;
  for (const [group, count] of inventory) {
    const required = Math.min(2, count - laterRounds * 2);
    if (required > 0 && laterRounds > 0) {
      const matching = [...preferred, ...remaining.filter((id) => avoid.has(id))]
        .filter((id) => groupFor(id) === group)
        .slice(0, Math.min(required, DIVE_LENGTH - ids.length));
      ids.push(...matching);
    }
  }

  // Finish the current rotation before reusing a question. Prefer a mix of topics first.
  fillRound(ids, preferred, 1);
  fillRound(ids, preferred, 2);
  fillRound(ids, remaining, 2);
  fillRound(ids, remaining, DIVE_LENGTH);

  if (remaining.length >= DIVE_LENGTH) {
    return { ids, seen: [...visited, ...ids] };
  }

  // The last few unused questions may share a round with the next rotation.
  fillRound(ids, pool.filter((id) => !avoid.has(id)), 2);
  fillRound(ids, pool.filter((id) => !avoid.has(id)), DIVE_LENGTH);
  fillRound(ids, pool, DIVE_LENGTH);
  return { ids, seen: ids.filter((id) => visited.has(id)) };
}

export function nextDailyReset(now: Date = new Date()): Date {
  const nextDate = addDays(dailyDateKey(now), 1);
  // Eastern midnight is 04:00 UTC during daylight time and 05:00 UTC during standard time.
  const daylightMidnight = new Date(`${nextDate}T04:00:00Z`);
  return dailyDateKey(daylightMidnight) === nextDate ? daylightMidnight : new Date(`${nextDate}T05:00:00Z`);
}

export const msUntilNextReset = (now: Date = new Date()): number => nextDailyReset(now).getTime() - now.getTime();

export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
}

export function formatDisplayDate(key: string, locale?: string): string {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}
