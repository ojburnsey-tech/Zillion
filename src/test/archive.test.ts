import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { hydrateArchivePuzzle, isArchiveId, type CatalogBucket } from '../../server/archive-bank';
import plan from '../../server/question-bank/shards.json';
import { ARCHIVE_DATES, ARCHIVE_IDS, ARCHIVE_LAST_DATE, ARCHIVE_PUZZLES, archiveDiveIds } from '../data/archive';
import { getPuzzle, PUZZLE_META } from '../data/puzzles';
import { derivedAliases, promptWords } from '../lib/aliases';
import { addDays, archiveDiveForDate, drawQuestionRound } from '../lib/dates';
import { DIVE_LENGTH, newDive, startPrompt, submitAnswer } from '../lib/game';
import { matchAnswer } from '../lib/matcher';
import { TIERS } from '../lib/tiers';

const shardFiles = plan.shards.map((shard, index) => ({
  ...shard,
  bytes: new Uint8Array(readFileSync(resolve(process.cwd(), `question-bank-data/shard-${index}.bin`))),
}));

const bucket: CatalogBucket = {
  async head(key) {
    const shard = shardFiles.find((item) => item.key === key);
    return shard ? { size: shard.size } : key === plan.readyKey ? { size: 5 } : null;
  },
  async get(key, { range: { offset, length } }) {
    const shard = shardFiles.find((item) => item.key === key);
    if (!shard) return null;
    const bytes = shard.bytes.slice(offset, offset + length);
    return { body: new ReadableStream({ start(controller) { controller.enqueue(bytes); controller.close(); } }) };
  },
  async put() {
    throw new Error('read-only');
  },
};

describe('scraped question archive', () => {
  it('holds 144 complete dives of seven prompts', () => {
    expect(ARCHIVE_PUZZLES).toHaveLength(1008);
    expect(new Set(ARCHIVE_IDS).size).toBe(1008);
    expect(ARCHIVE_DATES).toHaveLength(144);
    for (const date of ARCHIVE_DATES) expect(archiveDiveIds(date)).toHaveLength(DIVE_LENGTH);
    const points = new Set(TIERS.map((tier) => tier.points));
    for (const puzzle of ARCHIVE_PUZZLES) {
      expect(getPuzzle(puzzle.id)).toBe(puzzle);
      expect(PUZZLE_META[puzzle.id]?.short).toBeTruthy();
      expect(puzzle.tierCounts!.every(([score]) => points.has(score))).toBe(true);
      expect(puzzle.tierCounts!.reduce((sum, [, count]) => sum + count, 0)).toBe(puzzle.answerCount);
    }
  });

  it('plays each archived date in its original prompt order', () => {
    expect(archiveDiveForDate('2026-07-16')).toEqual([100101, 100102, 100103, 100104, 100105, 100106, 100107]);
    expect(archiveDiveForDate('2026-12-06').map((id) => getPuzzle(id)!.prompt)[0]).toBe('Types of bread or flatbread');
  });

  it('cycles through every archived dive once after the archive ends', () => {
    const days = ARCHIVE_DATES.map((_, index) => archiveDiveForDate(addDays(ARCHIVE_LAST_DATE, index + 1)));
    expect(days[0]).not.toEqual(archiveDiveIds(ARCHIVE_LAST_DATE));
    expect(new Set(days.map((ids) => ids[0])).size).toBe(ARCHIVE_DATES.length);
    expect(archiveDiveForDate(addDays(ARCHIVE_LAST_DATE, ARCHIVE_DATES.length + 1))).toEqual(days[0]);
    for (const ids of days) expect(ids.every(isArchiveId)).toBe(true);
  });

  it('draws practice dives from the whole archive without repeating recent prompts', () => {
    const recent = archiveDiveForDate('2026-12-06');
    const { ids } = drawQuestionRound(1234, [], recent, ARCHIVE_IDS);
    expect(ids).toHaveLength(DIVE_LENGTH);
    expect(new Set(ids).size).toBe(DIVE_LENGTH);
    expect(ids.every(isArchiveId)).toBe(true);
    expect(ids.some((id) => recent.includes(id))).toBe(false);
  });

  it('accepts common variants of answer names', () => {
    expect(derivedAliases('Army Museum (Paris)')).toEqual(['Army Museum']);
    expect(derivedAliases('Saint Lucia')).toEqual(['St Lucia']);
    expect(derivedAliases('Mt. Everest')).toEqual(['Everest', 'Mount Everest']);
    expect(derivedAliases('Kangaroo')).toEqual([]);
  });

  it('grades guesses with the scraped tiers', async () => {
    const puzzle = (await hydrateArchivePuzzle(100101, bucket))!;
    expect(puzzle.answers).toHaveLength(39);
    const score = (guess: string) => {
      const match = matchAnswer(puzzle, guess);
      return match.kind === 'exact' ? puzzle.answers[match.answerIndex].score : null;
    };
    expect(score('Kouprey')).toBe(100);
    expect(score('kea')).toBe(85);
    expect(score('Kangaroo')).toBeLessThan(85);
    expect(score('Lion')).toBeNull();

    let dive = startPrompt(newDive(archiveDiveForDate('2026-07-16')), 1_000, 25);
    const graded = submitAnswer(dive, puzzle, 'kouprey', 2_000);
    expect(graded.outcome.type).toBe('hit');
    dive = graded.dive;
    expect(dive.results[0]).toMatchObject({ canonical: 'Kouprey', score: 100 });
  });

  it('keeps facts attached to answers', async () => {
    const id = ARCHIVE_PUZZLES.find((p) => p.prompt === "Name a national capital that is not its country's largest city")!.id;
    const puzzle = (await hydrateArchivePuzzle(id, bucket))!;
    expect(puzzle.answers.find((a) => a.canonical === 'Gitega')?.fact).toMatch(/Burundi/);
  });
});

describe('answer variants', () => {
  it('drops category words named in the prompt', () => {
    const bread = promptWords('Types of bread or flatbread');
    expect(derivedAliases('Rye bread', bread)).toEqual(['Rye']);
    expect(derivedAliases('Lake Victoria', promptWords('Name a lake'))).toEqual(['Victoria']);
    expect(derivedAliases('South Africa', promptWords('Name a country in Africa'))).toEqual([]);
    expect(derivedAliases('Rapunzel’s Prince', promptWords('Fictional princes or princesses'))).toEqual([]);
    expect(derivedAliases('Mount Everest')).toEqual(expect.arrayContaining(['Everest', 'Mt Everest']));
  });

  it('reuses the built-in bank aliases for well-known names', async () => {
    const puzzle = (await hydrateArchivePuzzle(100102, bucket))!;
    const congo = puzzle.answers.find((a) => a.canonical === 'Democratic Republic of the Congo')!;
    expect(congo.aliases).toEqual(expect.arrayContaining(['DRC', 'DR Congo']));
    const match = matchAnswer(puzzle, 'DRC');
    expect(match.kind === 'exact' && puzzle.answers[match.answerIndex].canonical).toBe('Democratic Republic of the Congo');
  });
});
