import { beforeAll, describe, expect, it } from 'vitest';
import { POOL_IDS, SEED_PUZZLES, type DailyPuzzle } from '../data/puzzles';
import { addDays, daysBetween, diveForDate, formatCountdown, dailyDateKey, msUntilNextReset, nextDailyReset, pickDive } from '../lib/dates';
import { currentPuzzleId, expirePrompt, newDive, startPrompt, submitAnswer, type DiveState } from '../lib/game';
import { getPuzzle } from '../data/puzzles';
import { buildShareText, publicAppUrl } from '../lib/share';
import { computeStats } from '../lib/stats';
import { createStore, diveFor, KEYS, memoryStorage, recordDailyResult, type ResultsData, type StorageLike } from '../lib/storage';

beforeAll(() => {
  process.env.TZ = 'Europe/London';
});

const IDS = [5, 1, 2, 4, 3, 24, 25];

function play(ids: number[], raws: string[]): DiveState {
  let dive = newDive(ids);
  let t = 1_000_000;
  for (const raw of raws) {
    dive = startPrompt(dive, t, 30);
    const puzzle = getPuzzle(currentPuzzleId(dive)!)!;
    const attempt = submitAnswer(dive, puzzle, raw, t + 1000);
    dive = attempt.outcome.type === 'miss' ? expirePrompt(dive, puzzle, t + 30_000, '').dive : attempt.dive;
    t += 60_000;
  }
  return dive;
}

describe('dates and daily dives', () => {
  it('counts calendar days across DST changes', () => {
    expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2);
    expect(daysBetween('2026-10-24', '2026-10-26')).toBe(2);
    expect(addDays('2026-03-29', 1)).toBe('2026-03-30');
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31');
  });

  it('uses the local calendar date and next local midnight', () => {
    expect(dailyDateKey(new Date('2026-12-07T04:59:59Z'))).toBe('2026-12-06');
    expect(dailyDateKey(new Date('2026-12-07T05:00:00Z'))).toBe('2026-12-07');
    expect(nextDailyReset(new Date('2026-06-10T22:00:00Z')).toISOString()).toBe('2026-06-11T04:00:00.000Z');
    expect(msUntilNextReset(new Date('2026-06-11T03:59:00Z'))).toBe(60_000);
    expect(msUntilNextReset(new Date('2026-03-08T05:00:00Z'))).toBe(23 * 3_600_000);
    expect(msUntilNextReset(new Date('2026-11-01T04:00:00Z'))).toBe(25 * 3_600_000);
    expect(formatCountdown(3_723_000)).toBe('01:02:03');
  });

  it('builds a stable seven-prompt dive of distinct categories each day', () => {
    const today = diveForDate('2026-12-06');
    expect(today).toHaveLength(7);
    expect(new Set(today).size).toBe(7);
    expect(today.every((id) => POOL_IDS.includes(id))).toBe(true);
    expect(diveForDate('2026-12-06')).toEqual(today);
    expect(diveForDate('2026-12-07')).not.toEqual(today);
  });

  it('varies dives across a month', () => {
    const dives = Array.from({ length: 30 }, (_, i) => diveForDate(addDays('2026-12-01', i)).join(','));
    expect(new Set(dives).size).toBe(30);
    const used = new Set(dives.flatMap((d) => d.split(',').map(Number)));
    expect(used.size).toBeGreaterThan(POOL_IDS.length * 0.8);
  });

  it('puts an explicitly dated puzzle into that day’s dive', () => {
    const special: DailyPuzzle = { ...SEED_PUZZLES[0], id: 99, date: '2026-12-25' };
    const pool = [...SEED_PUZZLES, special];
    expect(diveForDate('2026-12-25', pool)[0]).toBe(99);
    expect(diveForDate('2026-12-24', pool)).not.toContain(99);
  });

  it('builds random practice dives from a seed', () => {
    expect(pickDive(42)).toEqual(pickDive(42));
    expect(pickDive(42)).toHaveLength(7);
  });
});

describe('progress keyed by date', () => {
  it('restores a stored dive only when it matches that day’s prompts', () => {
    const played = play(IDS, ['Earth']);
    expect(diveFor(played, IDS).results).toHaveLength(1);
    expect(diveFor(played, [1, 2, 3, 4, 5])).toEqual(newDive([1, 2, 3, 4, 5]));
  });

  it('rejects a stored dive whose answers no longer line up', () => {
    const played = play(IDS, ['Earth']);
    const tampered: DiveState = { ...played, results: [{ ...played.results[0], canonical: 'Pluto' }] };
    expect(diveFor(tampered, IDS)).toEqual(newDive(IDS));
  });
});

describe('stats and streaks', () => {
  const day = (date: string, score = 100, goldCount = 0): ResultsData[string] => ({
    date,
    puzzleIds: IDS,
    score,
    slotScores: [score, 0, 0, 0, 0],
    misses: 4,
    goldCount,
  });

  it('records each date once from a completed dive', () => {
    const dive = play(IDS, ['Haumea', 'Turkey', 'Oxygen', 'Goat', 'Texas', 'Comoros', 'Orion']);
    expect(dive.status).toBe('complete');
    let results: ResultsData = {};
    results = recordDailyResult(results, '2026-12-06', dive);
    expect(recordDailyResult(results, '2026-12-06', dive)).toBe(results);
    expect(results['2026-12-06']).toMatchObject({ score: 315, misses: 1, goldCount: 2 });
    expect(computeStats(results, '2026-12-06')).toMatchObject({ played: 1, currentStreak: 1, bestScore: 315, goldFound: 2 });
  });

  it('keeps one daily record when an old five-question run is replaced', () => {
    const date = '2026-12-06';
    const old = play(IDS.slice(0, 5), ['Earth', 'France', 'Gold', 'Rat', 'Ohio']);
    const next = play(IDS, ['Haumea', 'Liechtenstein', 'Praseodymium', 'Goat', 'Delaware', 'Sao Tome', 'Reticulum']);
    const history = recordDailyResult(recordDailyResult({}, date, old), date, next);
    expect(Object.keys(history)).toEqual([date]);
    expect(history[date].score).toBe(700);
    expect(recordDailyResult(history, date, old)).toBe(history);
  });

  it('ignores unfinished dives', () => {
    expect(recordDailyResult({}, '2026-12-06', play(IDS, ['Earth']))).toEqual({});
  });

  it('continues the streak from yesterday while today is unfinished', () => {
    const results: ResultsData = {
      '2026-12-03': day('2026-12-03', 100),
      '2026-12-04': day('2026-12-04', 200, 2),
      '2026-12-05': day('2026-12-05', 301, 1),
    };
    expect(computeStats(results, '2026-12-06')).toMatchObject({ played: 3, currentStreak: 3, longestStreak: 3, averageScore: 200, goldFound: 3 });
    expect(computeStats(results, '2026-12-07').currentStreak).toBe(0);
  });

  it('breaks streaks on gaps and counts across DST', () => {
    const results: ResultsData = Object.fromEntries(
      ['2026-10-23', '2026-10-24', '2026-10-25', '2026-10-26', '2026-11-10', '2026-11-11'].map((d) => [d, day(d)]),
    );
    expect(computeStats(results, '2026-11-11')).toMatchObject({ longestStreak: 4, currentStreak: 2 });
  });
});

describe('storage', () => {
  it('round-trips versioned progress and settings', () => {
    const storage = memoryStorage();
    const store = createStore({ storage, persistent: true });
    const dive = play(IDS, ['Earth', 'France']);
    store.saveProgress({ daily: { '2026-12-06': dive }, practice: dive });
    store.saveSettings({ muted: true, extraTime: true, reduceMotion: true });
    expect(JSON.parse(storage.getItem(KEYS.progress)!).version).toBe(2);
    const reopened = createStore({ storage, persistent: true });
    expect(reopened.loadProgress().daily['2026-12-06']).toEqual(dive);
    expect(reopened.loadSettings()).toEqual({ muted: true, extraTime: true, reduceMotion: true });
  });

  it('keeps practice isolated from daily results', () => {
    const store = createStore({ storage: memoryStorage(), persistent: true });
    const practice = play(IDS, ['Haumea', 'France', 'Gold', 'Rat', 'Ohio', 'Egypt', 'Orion']);
    store.saveProgress({ daily: {}, practice });
    expect(store.loadProgress().practice?.status).toBe('complete');
    expect(store.loadResults()).toEqual({});
    expect(computeStats(store.loadResults(), '2026-12-06').played).toBe(0);
  });

  it('restores the current practice rotation after a page reload', () => {
    const storage = memoryStorage();
    const first = createStore({ storage, persistent: true });
    const practiceSeen = POOL_IDS.slice(0, 14);
    const practice = newDive(practiceSeen.slice(7));
    first.saveProgress({ daily: {}, practice, practiceSeen: [...practiceSeen, ...practice.puzzleIds, -1] });
    const reopened = createStore({ storage, persistent: true });
    expect(reopened.loadProgress()).toEqual({ daily: {}, practice, practiceSeen });
  });

  it('recovers from corrupt, old-version or malformed data', () => {
    const storage = memoryStorage();
    storage.setItem(KEYS.progress, '{not json');
    storage.setItem(KEYS.results, JSON.stringify({ version: 1, data: {} }));
    storage.setItem(KEYS.settings, JSON.stringify({ version: 2, data: 'loud' }));
    const store = createStore({ storage, persistent: true });
    expect(store.loadProgress()).toEqual({ daily: {}, practice: null });
    expect(store.loadResults()).toEqual({});
    expect(store.loadSettings()).toEqual({ muted: false, extraTime: false, reduceMotion: false });
    storage.setItem(KEYS.progress, JSON.stringify({ version: 2, data: { daily: { '2026-12-06': { status: 'answering' } }, practice: 5 } }));
    expect(store.loadProgress()).toEqual({ daily: {}, practice: null });
  });

  it('survives storage that throws', () => {
    const broken: StorageLike = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('quota');
      },
      removeItem: () => undefined,
    };
    const store = createStore({ storage: broken, persistent: false });
    expect(store.loadProgress()).toEqual({ daily: {}, practice: null });
    expect(store.saveResults({})).toBe(false);
  });
});

describe('share text', () => {
  it('has mode, date, score, depth, emoji per prompt and misses but no answers', () => {
    const dive = play(IDS, ['Haumea', 'Turkey', 'Oxygen', 'Goat', 'Texas', 'Comoros', 'Orion']);
    const text = buildShareText({ mode: 'daily', dateKey: '2026-12-06', dive, url: null });
    expect(text).toBe(['ZILLION · 2026-12-06', '315/700 · 3,150 m deep', '🟨100 ▫️ ⬜10 🟨100 ⬜10 🟪85 ⬜10', 'Misses: 1/7'].join('\n'));
    for (const word of ['Haumea', 'Oxygen', 'Goat', 'Texas', 'planet']) expect(text).not.toContain(word);
  });

  it('labels practice and appends public URLs only', () => {
    const dive = play(IDS, ['Earth', 'France', 'Gold', 'Rat', 'Ohio']);
    const text = buildShareText({ mode: 'practice', dateKey: '2026-12-06', dive, url: 'https://zillion.example/' });
    expect(text.split('\n')[0]).toBe('ZILLION · Practice dive');
    expect(text.endsWith('https://zillion.example/')).toBe(true);
    const loc = (hostname: string, protocol = 'https:') => ({ protocol, hostname, origin: `${protocol}//${hostname}`, pathname: '/' });
    expect(publicAppUrl(loc('localhost', 'http:'))).toBeNull();
    expect(publicAppUrl(loc('zillion.example'))).toBe('https://zillion.example/');
  });
});
