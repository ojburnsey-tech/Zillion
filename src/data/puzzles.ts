import { ARCHIVE_META, ARCHIVE_PUZZLES } from './archive';
import { generalBanks } from './generalBanks';
import varietyBanks from './varietyBanks.json';
import { wideBanks } from './wideBanks';

export interface AnswerEntry {
  canonical: string;
  aliases: string[];
  score: number;
  sourceUrl?: string;
  fact?: string;
}

export interface DailyPuzzle {
  id: number;
  date: string;
  prompt: string;
  answers: AnswerEntry[];
  answerCount?: number;
  tierCounts?: [number, number][];
  rotationOnly?: boolean;
  strictFuzzy?: boolean;
  guardNames?: ReadonlySet<string>;
}

export interface PuzzleMeta {
  short: string;
  note?: string;
  source?: string;
  group?: string;
}

type Row = [canonical: string, score: number, ...aliases: string[]];

// The editorial familiarity order is converted to one of the six actual scoring tiers.
function scoreFromRarity(rarity: number): number {
  if (rarity < 15) return 10;
  if (rarity < 25) return 15;
  if (rarity < 45) return 30;
  if (rarity < 75) return 60;
  if (rarity < 96) return 85;
  return 100;
}

const entries = (rows: Row[]): AnswerEntry[] =>
  rows.map(([canonical, rarity, ...aliases]) => ({ canonical, score: scoreFromRarity(rarity), aliases }));

const europe = entries([
  ['France', 3],
  ['Germany', 2],
  ['Italy', 3],
  ['Spain', 4],
  ['United Kingdom', 5, 'UK', 'Great Britain', 'Britain', 'United Kingdom of Great Britain and Northern Ireland'],
  ['Russia', 7, 'Russian Federation'],
  ['Portugal', 8],
  ['Greece', 9],
  ['Ireland', 12, 'Republic of Ireland', 'Eire'],
  ['Netherlands', 12, 'Holland'],
  ['Poland', 14],
  ['Switzerland', 14],
  ['Sweden', 13],
  ['Norway', 14],
  ['Ukraine', 16],
  ['Belgium', 17],
  ['Denmark', 18],
  ['Austria', 19],
  ['Finland', 21],
  ['Iceland', 25],
  ['Hungary', 29],
  ['Romania', 31],
  ['Czechia', 34, 'Czech Republic'],
  ['Croatia', 35],
  ['Bulgaria', 39],
  ['Luxembourg', 41],
  ['Monaco', 43],
  ['Serbia', 45],
  ['Malta', 48],
  ['Slovakia', 51],
  ['Estonia', 53],
  ['Lithuania', 55],
  ['Slovenia', 55],
  ['Belarus', 57],
  ['Latvia', 57],
  ['Albania', 59],
  ['Holy See', 62, 'Vatican City', 'Vatican', 'Vatican City State'],
  ['Bosnia and Herzegovina', 65, 'Bosnia', 'Bosnia-Herzegovina'],
  ['Andorra', 67],
  ['San Marino', 70],
  ['Montenegro', 73],
  ['North Macedonia', 76, 'Macedonia'],
  ['Moldova', 85, 'Republic of Moldova'],
  ['Liechtenstein', 97],
]);

const elements = entries([
  ['Hydrogen', 3],
  ['Helium', 4],
  ['Lithium', 10],
  ['Beryllium', 38],
  ['Boron', 30],
  ['Carbon', 2],
  ['Nitrogen', 5],
  ['Oxygen', 1],
  ['Fluorine', 18],
  ['Neon', 12],
  ['Sodium', 8],
  ['Magnesium', 14],
  ['Aluminium', 10, 'Aluminum'],
  ['Silicon', 16],
  ['Phosphorus', 22],
  ['Sulfur', 14, 'Sulphur'],
  ['Chlorine', 12],
  ['Argon', 22],
  ['Potassium', 12],
  ['Calcium', 10],
  ['Scandium', 66],
  ['Titanium', 16],
  ['Vanadium', 52],
  ['Chromium', 34],
  ['Manganese', 36],
  ['Iron', 4],
  ['Cobalt', 26],
  ['Nickel', 14],
  ['Copper', 6],
  ['Zinc', 12],
  ['Gallium', 48],
  ['Germanium', 54],
  ['Arsenic', 28],
  ['Selenium', 50],
  ['Bromine', 36],
  ['Krypton', 30],
  ['Rubidium', 62],
  ['Strontium', 52],
  ['Yttrium', 78],
  ['Zirconium', 54],
  ['Niobium', 72],
  ['Molybdenum', 64],
  ['Technetium', 82],
  ['Ruthenium', 78],
  ['Rhodium', 70],
  ['Palladium', 48],
  ['Silver', 4],
  ['Cadmium', 46],
  ['Indium', 66],
  ['Tin', 10],
  ['Antimony', 56],
  ['Tellurium', 70],
  ['Iodine', 26],
  ['Xenon', 32],
  ['Caesium', 46, 'Cesium'],
  ['Barium', 42],
  ['Lanthanum', 74],
  ['Cerium', 76],
  ['Praseodymium', 98],
  ['Neodymium', 64],
  ['Promethium', 86],
  ['Samarium', 84],
  ['Europium', 76],
  ['Gadolinium', 80],
  ['Terbium', 88],
  ['Dysprosium', 90],
  ['Holmium', 90],
  ['Erbium', 86],
  ['Thulium', 96],
  ['Ytterbium', 88],
  ['Lutetium', 94],
  ['Hafnium', 84],
  ['Tantalum', 76],
  ['Tungsten', 30, 'Wolfram'],
  ['Rhenium', 82],
  ['Osmium', 64],
  ['Iridium', 58],
  ['Platinum', 8],
  ['Gold', 3],
  ['Mercury', 8],
  ['Thallium', 70],
  ['Lead', 6],
  ['Bismuth', 54],
  ['Polonium', 44],
  ['Astatine', 84],
  ['Radon', 30],
  ['Francium', 70],
  ['Radium', 34],
  ['Actinium', 82],
  ['Thorium', 52],
  ['Protactinium', 92],
  ['Uranium', 8],
  ['Neptunium', 58],
  ['Plutonium', 14],
  ['Americium', 62],
  ['Curium', 66],
  ['Berkelium', 74],
  ['Californium', 66],
  ['Einsteinium', 50],
  ['Fermium', 68],
  ['Mendelevium', 72],
  ['Nobelium', 74],
  ['Lawrencium', 86],
  ['Rutherfordium', 80],
  ['Dubnium', 88],
  ['Seaborgium', 86],
  ['Bohrium', 84],
  ['Hassium', 94],
  ['Meitnerium', 90],
  ['Darmstadtium', 92],
  ['Roentgenium', 92],
  ['Copernicium', 86],
  ['Nihonium', 92],
  ['Flerovium', 92],
  ['Moscovium', 94],
  ['Livermorium', 92],
  ['Tennessine', 96],
  ['Oganesson', 90],
]);

const usStates = entries([
  ['Alabama', 26, 'AL'],
  ['Alaska', 6, 'AK'],
  ['Arizona', 10, 'AZ'],
  ['Arkansas', 44, 'AR'],
  ['California', 1, 'CA'],
  ['Colorado', 14, 'CO'],
  ['Connecticut', 72, 'CT'],
  ['Delaware', 96, 'DE'],
  ['Florida', 3, 'FL'],
  ['Georgia', 14, 'GA'],
  ['Hawaii', 6, 'HI'],
  ['Idaho', 26, 'ID'],
  ['Illinois', 22, 'IL'],
  ['Indiana', 36, 'IN'],
  ['Iowa', 35, 'IA'],
  ['Kansas', 30, 'KS'],
  ['Kentucky', 34, 'KY'],
  ['Louisiana', 20, 'LA'],
  ['Maine', 40, 'ME'],
  ['Maryland', 48, 'MD'],
  ['Massachusetts', 26, 'MA'],
  ['Michigan', 18, 'MI'],
  ['Minnesota', 28, 'MN'],
  ['Mississippi', 34, 'MS'],
  ['Missouri', 64, 'MO'],
  ['Montana', 22, 'MT'],
  ['Nebraska', 40, 'NE'],
  ['Nevada', 12, 'NV'],
  ['New Hampshire', 70, 'NH'],
  ['New Jersey', 22, 'NJ'],
  ['New Mexico', 18, 'NM'],
  ['New York', 3, 'NY', 'New York State'],
  ['North Carolina', 22, 'NC'],
  ['North Dakota', 30, 'ND'],
  ['Ohio', 20, 'OH'],
  ['Oklahoma', 24, 'OK'],
  ['Oregon', 12, 'OR'],
  ['Pennsylvania', 28, 'PA'],
  ['Rhode Island', 82, 'RI'],
  ['South Carolina', 30, 'SC'],
  ['South Dakota', 32, 'SD'],
  ['Tennessee', 30, 'TN'],
  ['Texas', 2, 'TX'],
  ['Utah', 18, 'UT'],
  ['Vermont', 78, 'VT'],
  ['Virginia', 24, 'VA'],
  ['Washington', 8, 'WA', 'Washington State'],
  ['West Virginia', 46, 'WV'],
  ['Wisconsin', 30, 'WI'],
  ['Wyoming', 52, 'WY'],
]);

const zodiac = entries([
  ['Dragon', 6],
  ['Tiger', 12],
  ['Rat', 18, 'Mouse'],
  ['Snake', 22, 'Serpent'],
  ['Monkey', 24],
  ['Horse', 30],
  ['Dog', 32],
  ['Pig', 60, 'Boar', 'Hog'],
  ['Rabbit', 70, 'Hare'],
  ['Ox', 82, 'Cow', 'Bull', 'Buffalo', 'Water Buffalo'],
  ['Rooster', 88, 'Chicken', 'Cockerel', 'Hen'],
  ['Goat', 97, 'Sheep', 'Ram'],
]);

const planets = entries([
  ['Earth', 2],
  ['Mars', 4],
  ['Jupiter', 6],
  ['Saturn', 8],
  ['Venus', 10],
  ['Mercury', 14],
  ['Neptune', 18],
  ['Uranus', 20],
  ['Pluto', 30],
  ['Ceres', 82],
  ['Eris', 88],
  ['Makemake', 96],
  ['Haumea', 97],
]);

const nobleGases = entries([
  ['Helium', 6],
  ['Neon', 10],
  ['Argon', 30],
  ['Krypton', 40],
  ['Xenon', 52],
  ['Radon', 62],
  ['Oganesson', 97],
]);

const continents = entries([
  ['Africa', 3],
  ['Asia', 4],
  ['Europe', 5],
  ['North America', 9],
  ['South America', 12],
  ['Australia', 52, 'Oceania', 'Australasia', 'Australia and Oceania'],
  ['Antarctica', 78],
]);

const oceans = entries([
  ['Pacific', 3, 'Pacific Ocean'],
  ['Atlantic', 4, 'Atlantic Ocean'],
  ['Indian', 14, 'Indian Ocean'],
  ['Arctic', 30, 'Arctic Ocean'],
  ['Southern', 86, 'Southern Ocean', 'Antarctic', 'Antarctic Ocean'],
]);

const greatLakes = entries([
  ['Lake Michigan', 8, 'Michigan'],
  ['Lake Superior', 12, 'Superior'],
  ['Lake Ontario', 20, 'Ontario'],
  ['Lake Erie', 34, 'Erie'],
  ['Lake Huron', 78, 'Huron'],
]);

const rainbow = entries([
  ['Red', 2],
  ['Green', 3],
  ['Blue', 3],
  ['Orange', 4],
  ['Yellow', 4],
  ['Violet', 40, 'Purple'],
  ['Indigo', 82],
]);

const niCounties = entries([
  ['Antrim', 10, 'County Antrim', 'Co Antrim'],
  ['Down', 14, 'County Down', 'Co Down'],
  ['Armagh', 22, 'County Armagh', 'Co Armagh'],
  ['Tyrone', 24, 'County Tyrone', 'Co Tyrone'],
  ['Londonderry', 30, 'Derry', 'County Londonderry', 'County Derry', 'Co Londonderry', 'Co Derry'],
  ['Fermanagh', 80, 'County Fermanagh', 'Co Fermanagh'],
]);

const greekLetters = entries([
  ['Alpha', 2],
  ['Beta', 4],
  ['Gamma', 6],
  ['Delta', 6],
  ['Pi', 6],
  ['Omega', 8],
  ['Sigma', 12],
  ['Lambda', 18],
  ['Epsilon', 22],
  ['Omicron', 24],
  ['Theta', 26],
  ['Kappa', 28],
  ['Zeta', 30],
  ['Phi', 30],
  ['Tau', 32],
  ['Mu', 34],
  ['Chi', 36],
  ['Iota', 40],
  ['Rho', 44],
  ['Psi', 46],
  ['Nu', 50],
  ['Eta', 68],
  ['Xi', 70],
  ['Upsilon', 84],
]);

const g7 = entries([
  ['United States', 3, 'US', 'USA', 'United States of America', 'America'],
  ['United Kingdom', 8, 'UK', 'Britain', 'Great Britain'],
  ['Germany', 10],
  ['France', 12],
  ['Japan', 14],
  ['Canada', 52],
  ['Italy', 78],
]);

const germanyNeighbours = entries([
  ['France', 4],
  ['Austria', 6],
  ['Poland', 8],
  ['Switzerland', 10],
  ['Netherlands', 14, 'Holland'],
  ['Belgium', 22],
  ['Czechia', 30, 'Czech Republic'],
  ['Denmark', 40],
  ['Luxembourg', 84],
]);

const southAmerica = entries([
  ['Brazil', 2],
  ['Argentina', 4],
  ['Chile', 8],
  ['Peru', 10],
  ['Colombia', 10],
  ['Venezuela', 16],
  ['Bolivia', 22],
  ['Ecuador', 26],
  ['Uruguay', 34],
  ['Paraguay', 38],
  ['Guyana', 76],
  ['Suriname', 90, 'Surinam'],
]);

const ancientWonders = entries([
  ['Great Pyramid of Giza', 4, 'Great Pyramid', 'Pyramid of Giza', 'Pyramids of Giza', 'Pyramids', 'Giza Pyramid'],
  ['Hanging Gardens of Babylon', 8, 'Hanging Gardens'],
  ['Colossus of Rhodes', 14, 'Colossus'],
  ['Lighthouse of Alexandria', 30, 'Pharos of Alexandria', 'Pharos', 'Alexandria Lighthouse'],
  ['Statue of Zeus at Olympia', 56, 'Statue of Zeus', 'Zeus at Olympia', 'Statue of Zeus at Olympus'],
  ['Temple of Artemis at Ephesus', 72, 'Temple of Artemis', 'Artemision', 'Temple of Diana'],
  ['Mausoleum at Halicarnassus', 84, 'Mausoleum of Halicarnassus', 'Mausoleum', 'Tomb of Mausolus'],
]);

const chessPieces = entries([
  ['King', 2],
  ['Queen', 3],
  ['Pawn', 8],
  ['Knight', 10, 'Horse'],
  ['Bishop', 14],
  ['Rook', 76, 'Castle'],
]);

const platonicSolids = entries([
  ['Cube', 4, 'Hexahedron', 'Regular hexahedron'],
  ['Tetrahedron', 12, 'Regular tetrahedron'],
  ['Octahedron', 30, 'Regular octahedron'],
  ['Dodecahedron', 46, 'Regular dodecahedron'],
  ['Icosahedron', 78, 'Regular icosahedron'],
]);

const nordic = entries([
  ['Sweden', 4],
  ['Norway', 4],
  ['Denmark', 8],
  ['Finland', 14],
  ['Iceland', 78],
]);

const centralAmerica = entries([
  ['Panama', 8],
  ['Costa Rica', 10],
  ['Guatemala', 14],
  ['Honduras', 20],
  ['Nicaragua', 24],
  ['El Salvador', 30, 'Salvador'],
  ['Belize', 78],
]);

const deadlySins = entries([
  ['Lust', 4],
  ['Greed', 6, 'Avarice', 'Covetousness'],
  ['Pride', 8, 'Vanity', 'Superbia'],
  ['Envy', 10, 'Jealousy'],
  ['Wrath', 12, 'Anger', 'Rage'],
  ['Gluttony', 14],
  ['Sloth', 78, 'Acedia', 'Laziness'],
]);

const caspian = entries([
  ['Russia', 6, 'Russian Federation'],
  ['Iran', 10, 'Persia'],
  ['Kazakhstan', 24],
  ['Azerbaijan', 34],
  ['Turkmenistan', 78],
]);

const atmosphere = entries([
  ['Stratosphere', 4],
  ['Troposphere', 8],
  ['Mesosphere', 30],
  ['Thermosphere', 40],
  ['Exosphere', 76],
]);

export const SEED_PUZZLES: DailyPuzzle[] = [
  { id: 1, date: '2026-01-01', prompt: 'Name a European sovereign state', answers: europe },
  { id: 2, date: '2026-01-02', prompt: 'Name a chemical element', answers: elements },
  { id: 3, date: '2026-01-03', prompt: 'Name a US state', answers: usStates },
  { id: 4, date: '2026-01-04', prompt: 'Name a Chinese zodiac animal', answers: zodiac },
  { id: 5, date: '2026-01-05', prompt: 'Name a planet or dwarf planet in our Solar System', answers: planets },
];

export const POOL_PUZZLES: DailyPuzzle[] = [
  { id: 6, date: '2026-01-06', prompt: 'Name a noble gas', answers: nobleGases },
  { id: 7, date: '2026-01-07', prompt: 'Name a continent', answers: continents },
  { id: 8, date: '2026-01-08', prompt: "Name one of the world's five oceans", answers: oceans },
  { id: 9, date: '2026-01-09', prompt: 'Name one of the Great Lakes of North America', answers: greatLakes },
  { id: 10, date: '2026-01-10', prompt: 'Name a colour of the rainbow', answers: rainbow },
  { id: 11, date: '2026-01-11', prompt: 'Name a county of Northern Ireland', answers: niCounties },
  { id: 12, date: '2026-01-12', prompt: 'Name a letter of the Greek alphabet', answers: greekLetters },
  { id: 13, date: '2026-01-13', prompt: 'Name a G7 member country', answers: g7 },
  { id: 14, date: '2026-01-14', prompt: 'Name a country that borders Germany', answers: germanyNeighbours },
  { id: 15, date: '2026-01-15', prompt: 'Name a sovereign country in South America', answers: southAmerica },
  { id: 16, date: '2026-01-16', prompt: 'Name one of the Seven Wonders of the Ancient World', answers: ancientWonders },
  { id: 17, date: '2026-01-17', prompt: 'Name a chess piece', answers: chessPieces },
  { id: 18, date: '2026-01-18', prompt: 'Name a Platonic solid', answers: platonicSolids },
  { id: 19, date: '2026-01-19', prompt: 'Name a Nordic country', answers: nordic },
  { id: 20, date: '2026-01-20', prompt: 'Name a country in Central America', answers: centralAmerica },
  { id: 21, date: '2026-01-21', prompt: 'Name one of the seven deadly sins', answers: deadlySins },
  { id: 22, date: '2026-01-22', prompt: 'Name a country with a Caspian Sea coastline', answers: caspian },
  { id: 23, date: '2026-01-23', prompt: "Name a layer of Earth's atmosphere", answers: atmosphere },
];

export const EXTRA_PUZZLES: DailyPuzzle[] = [];

const WIDE_START = 24;
const widePuzzles: DailyPuzzle[] = wideBanks.map((bank, index) => ({
  id: WIDE_START + index,
  date: `2026-01-${WIDE_START + index}`,
  prompt: bank.prompt,
  answers: entries(bank.rows),
}));

const GENERAL_START = WIDE_START + widePuzzles.length;
const generalPuzzles = generalBanks.map((bank, index): DailyPuzzle => {
  const id = GENERAL_START + index;
  return {
    id,
    date: new Date(Date.UTC(2026, 0, id)).toISOString().slice(0, 10),
    prompt: bank.prompt,
    answers: entries(bank.rows),
  };
});

const VARIETY_START = GENERAL_START + generalPuzzles.length;
const varietyPuzzles = varietyBanks.map((bank, index): DailyPuzzle => {
  const id = VARIETY_START + index;
  return {
    id,
    date: new Date(Date.UTC(2026, 0, id)).toISOString().slice(0, 10),
    prompt: bank.prompt,
    answers: entries(bank.rows as Row[]),
    rotationOnly: true,
  };
});

export const BANK_PUZZLES: DailyPuzzle[] = [
  ...SEED_PUZZLES, ...POOL_PUZZLES, ...widePuzzles, ...generalPuzzles, ...varietyPuzzles,
];

export const PUZZLES: DailyPuzzle[] = [...BANK_PUZZLES, ...EXTRA_PUZZLES];

export const POOL_IDS: number[] = BANK_PUZZLES.filter((p) => p.answers.length >= 30).map((p) => p.id);
export const ORIGINAL_POOL_IDS = POOL_IDS.filter((id) => id < GENERAL_START);

export const GOLD_REQUIRED_IDS: number[] = [...new Set([...SEED_PUZZLES.map((p) => p.id), ...POOL_IDS])];

export const EXPECTED_SEED_COUNTS: Record<number, number> = {
  1: 44,
  2: 118,
  3: 50,
  4: 12,
  5: 13,
  6: 7,
  7: 7,
  8: 5,
  9: 5,
  10: 7,
  11: 6,
  12: 24,
  13: 7,
  14: 9,
  15: 12,
  16: 7,
  17: 6,
  18: 5,
  19: 5,
  20: 7,
  21: 7,
  22: 5,
  23: 5,
  24: 54,
  25: 88,
  26: 75,
  27: 64,
  28: 38,
  29: 32,
  30: 50,
  31: 31,
  32: 51,
  33: 35,
  34: 50,
  35: 32,
  36: 52,
};

export const PUZZLE_META: Record<number, PuzzleMeta> = {
  1: {
    short: 'Europe',
    group: 'geography',
    note: 'Based on the UN statistical definition of Europe',
    source: 'https://unstats.un.org/unsd/methodology/m49/overview',
  },
  2: { short: 'Elements', group: 'science', note: 'All 118 named elements', source: 'https://periodic-table.rsc.org/' },
  3: {
    short: 'US states',
    group: 'geography',
    note: 'The 50 states only, not DC or territories',
    source: 'https://www.census.gov/library/reference/code-lists/ansi/ansi-codes-for-states.html',
  },
  4: { short: 'Chinese zodiac', note: 'The twelve animals of the Chinese zodiac', source: 'https://www.si.edu/events/lunar-new-year' },
  5: {
    short: 'Planets',
    note: 'The eight planets plus the officially recognised dwarf planets',
    source: 'https://science.nasa.gov/solar-system/planets/',
  },
  6: { short: 'Noble gases', note: 'Group 18 of the periodic table', source: 'https://periodic-table.rsc.org/' },
  7: { short: 'Continents', note: 'The seven-continent model' },
  8: { short: 'Oceans' },
  9: { short: 'Great Lakes' },
  10: { short: 'Rainbow', note: 'The seven traditional colours' },
  11: { short: 'NI counties', note: 'The six traditional counties' },
  12: { short: 'Greek letters', note: 'The 24 letters of the modern alphabet' },
  13: { short: 'G7', note: 'Member countries, not the EU' },
  14: { short: 'Germany borders', note: 'Countries sharing a land border' },
  15: { short: 'South America', note: 'Sovereign states only, not territories', source: 'https://unstats.un.org/unsd/methodology/m49/overview' },
  16: { short: 'Ancient wonders' },
  17: { short: 'Chess pieces' },
  18: { short: 'Platonic solids', note: 'The five convex regular polyhedra' },
  19: { short: 'Nordic', note: 'Sovereign states only' },
  20: { short: 'Central America', note: 'The seven countries of the isthmus' },
  21: { short: 'Deadly sins' },
  22: { short: 'Caspian Sea' },
  23: { short: 'Atmosphere', note: 'The five main layers by temperature' },
  ...Object.fromEntries(wideBanks.map(({ short, note, source }, index) => {
    const groups = ['geography', 'science', 'geography', 'nature', 'literature', 'sport', 'film'];
    return [WIDE_START + index, { short, note, source, group: groups[index] }];
  })),
  ...Object.fromEntries(generalBanks.map(({ short, source, note, group }, index) =>
    [GENERAL_START + index, { short, source, note, group }],
  )),
  ...Object.fromEntries(varietyBanks.map(({ short, source, note, group }, index) =>
    [VARIETY_START + index, { short, source, note, group }],
  )),
  ...ARCHIVE_META,
};

const puzzleById = new Map([...PUZZLES, ...ARCHIVE_PUZZLES].map((puzzle) => [puzzle.id, puzzle]));

export const getPuzzle = (id: number): DailyPuzzle | undefined => puzzleById.get(id);

export const registerPuzzle = (puzzle: DailyPuzzle): void => {
  puzzleById.set(puzzle.id, puzzle);
};

export const puzzleLabel = (puzzle: DailyPuzzle): string => PUZZLE_META[puzzle.id]?.short ?? puzzle.prompt;
