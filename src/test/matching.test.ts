import { describe, expect, it } from 'vitest';
import { SEED_PUZZLES } from '../data/puzzles';
import { allowedEdits, damerauLevenshtein, matchAnswer } from '../lib/matcher';
import { normalize } from '../lib/normalize';

const [europe, elements, states, zodiac, planets] = SEED_PUZZLES;

const canonicalOf = (puzzle: (typeof SEED_PUZZLES)[number], input: string): string | null => {
  const m = matchAnswer(puzzle, input);
  return m.kind === 'exact' || m.kind === 'fuzzy' ? puzzle.answers[m.answerIndex].canonical : null;
};

describe('normalize', () => {
  it('folds case, accents, whitespace and punctuation', () => {
    expect(normalize('  ÉIRE  ')).toBe('eire');
    expect(normalize('Bosnia-Herzegovina')).toBe('bosnia herzegovina');
    expect(normalize('Bosnia & Herzegovina')).toBe('bosnia and herzegovina');
    expect(normalize('U.K.')).toBe('uk');
    expect(normalize("Côte d'Ivoire")).toBe('cote divoire');
    expect(normalize('Côte d’Ivoire')).toBe('cote divoire');
    expect(normalize('St. Kitts')).toBe('st kitts');
  });

  it('strips exactly one leading article', () => {
    expect(normalize('The United Kingdom')).toBe('united kingdom');
    expect(normalize('the the netherlands')).toBe('the netherlands');
    expect(normalize('An Ox')).toBe('ox');
    expect(normalize('a')).toBe('a');
  });

  it('reduces punctuation-only input to empty', () => {
    expect(normalize('  ?!.,-  ')).toBe('');
    expect(matchAnswer(europe, '...')).toEqual({ kind: 'empty' });
  });
});

describe('Damerau–Levenshtein', () => {
  it('treats an adjacent swap as one edit', () => {
    expect(damerauLevenshtein('frnace', 'france')).toBe(1);
    expect(damerauLevenshtein('kitten', 'sitting')).toBe(3);
    expect(damerauLevenshtein('abc', 'abc')).toBe(0);
  });

  it('uses the required thresholds', () => {
    expect([1, 4, 5, 8, 9, 20].map(allowedEdits)).toEqual([0, 0, 1, 1, 2, 2]);
  });
});

describe('aliases and exact matches', () => {
  it('matches the acceptance examples', () => {
    expect(canonicalOf(europe, 'Frnace')).toBe('France');
    expect(canonicalOf(europe, 'U.K.')).toBe('United Kingdom');
    expect(canonicalOf(europe, 'uk')).toBe('United Kingdom');
    expect(canonicalOf(europe, 'Czech Republic')).toBe('Czechia');
    expect(canonicalOf(europe, 'Vatican City')).toBe('Holy See');
    expect(canonicalOf(europe, 'the Holy See')).toBe('Holy See');
    expect(canonicalOf(europe, 'Russian Federation')).toBe('Russia');
    expect(canonicalOf(states, 'NY')).toBe('New York');
    expect(canonicalOf(states, 'ny')).toBe('New York');
    expect(canonicalOf(elements, 'Aluminum')).toBe('Aluminium');
    expect(canonicalOf(elements, 'cesium')).toBe('Caesium');
    expect(canonicalOf(elements, 'Sulphur')).toBe('Sulfur');
    expect(canonicalOf(zodiac, 'Sheep')).toBe('Goat');
    expect(canonicalOf(zodiac, 'Ram')).toBe('Goat');
    expect(canonicalOf(zodiac, 'Boar')).toBe('Pig');
    expect(canonicalOf(planets, 'Mars')).toBe('Mars');
  });

  it('accepts every USPS code exactly', () => {
    for (const a of states.answers) {
      const code = a.aliases.find((x) => /^[A-Z]{2}$/.test(x));
      expect(code, a.canonical).toBeDefined();
      expect(canonicalOf(states, code!)).toBe(a.canonical);
    }
    expect(canonicalOf(states, 'DC')).toBeNull();
    expect(canonicalOf(states, 'Washington DC')).toBeNull();
    expect(canonicalOf(states, 'Puerto Rico')).toBeNull();
  });
});

describe('typo tolerance', () => {
  it('uses exact matching only for inputs of four letters or fewer', () => {
    expect(matchAnswer(planets, 'Mar').kind).toBe('none');
    expect(matchAnswer(planets, 'Mras').kind).toBe('none');
    expect(matchAnswer(elements, 'Iorn').kind).toBe('none');
    expect(matchAnswer(zodiac, 'Rta').kind).toBe('none');
  });

  it('allows one edit for five to eight letters', () => {
    expect(canonicalOf(planets, 'Satrun')).toBe('Saturn');
    expect(canonicalOf(planets, 'Jupiterr')).toBe('Jupiter');
    expect(canonicalOf(europe, 'Frnaec')).toBeNull();
  });

  it('allows two edits for nine or more letters', () => {
    expect(canonicalOf(europe, 'Lichtenstien')).toBe('Liechtenstein');
    expect(canonicalOf(states, 'Pensilvania')).toBe('Pennsylvania');
    expect(canonicalOf(elements, 'Praseodimum')).toBe('Praseodymium');
    expect(canonicalOf(states, 'Pensilvanya')).toBeNull();
  });

  it('only compares names with the same number of words', () => {
    expect(canonicalOf(states, 'New Yrok')).toBe('New York');
    expect(matchAnswer(states, 'Newyork')).toEqual({ kind: 'fuzzy', answerIndex: states.answers.findIndex((a) => a.canonical === 'New York'), distance: 1 });
    expect(canonicalOf(europe, 'San Marnio')).toBe('San Marino');
  });

  it('suggests an omitted title only when the name identifies one answer', () => {
    const titled = { ...europe, answers: [{ canonical: 'King Arthur', aliases: [], score: 60 }] };
    expect(canonicalOf(titled, 'arthur')).toBe('King Arthur');
    const ambiguous = {
      ...titled,
      answers: [...titled.answers, { canonical: 'Prince Arthur', aliases: [], score: 85 }],
    };
    expect(matchAnswer(ambiguous, 'arthur')).toEqual({ kind: 'ambiguous', answerIndices: [0, 1] });
  });

  it('never fuzzy-matches short codes', () => {
    expect(matchAnswer(states, 'NYY').kind).toBe('none');
    expect(matchAnswer(europe, 'UKK').kind).toBe('none');
  });

  it('treats ties between distinct answers as ambiguous', () => {
    const tie = matchAnswer(elements, 'Crium');
    expect(tie.kind).toBe('ambiguous');
    if (tie.kind === 'ambiguous') {
      expect(tie.answerIndices.map((i) => elements.answers[i].canonical).sort()).toEqual(['Cerium', 'Curium']);
    }
    expect(matchAnswer(europe, 'Ieland').kind).toBe('ambiguous');
  });

  it('breaks near-ties with the first letter and a dropped letter', () => {
    expect(canonicalOf(elements, 'Badium')).toBe('Barium');
    expect(canonicalOf(elements, 'Rodium')).toBe('Rhodium');
  });

  it('catches typos anywhere in the name', () => {
    expect(canonicalOf(europe, 'Lxembourg')).toBe('Luxembourg');
    expect(canonicalOf(europe, 'Luxmebourg')).toBe('Luxembourg');
    expect(canonicalOf(europe, 'Luxemburg')).toBe('Luxembourg');
    expect(canonicalOf(europe, 'Lichtenstien')).toBe('Liechtenstein');
    expect(canonicalOf(europe, 'Bosnia Herzegovnia')).toBe('Bosnia and Herzegovina');
  });

  it('prefers an answer’s own name over another answer’s alias', () => {
    const shared = { ...europe, answers: [
      { canonical: 'Aurora (video game)', aliases: ['Aurora'], score: 85 },
      { canonical: 'Aurora', aliases: [], score: 10 },
    ] };
    expect(canonicalOf(shared, 'Aurorra')).toBe('Aurora');
  });

  it('does not treat aliases of the same answer as a tie', () => {
    expect(canonicalOf(zodiac, 'Sheeep')).toBe('Goat');
  });
});
