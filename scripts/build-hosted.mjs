import { readdir, readFile, mkdir, writeFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { build, createServer } from 'vite';

const root = process.cwd();
const output = resolve(root, 'dist');

const loader = await createServer({ configFile: false, logLevel: 'error', server: { middlewareMode: true } });
let bank;
try {
  bank = await loader.ssrLoadModule('/src/data/puzzles.ts');
} finally {
  await loader.close();
}

const publicPuzzles = bank.PUZZLES.map(({ answers, ...puzzle }) => {
  const tiers = new Map();
  for (const { score } of answers) tiers.set(score, (tiers.get(score) ?? 0) + 1);
  return { ...puzzle, answers: [], answerCount: answers.length, tierCounts: [...tiers] };
});

const catalog = [
  `import { ARCHIVE_PUZZLES } from ${JSON.stringify(resolve(root, 'src/data/archive.ts'))};`,
  `export const PUZZLES = ${JSON.stringify(publicPuzzles)};`,
  `export const POOL_IDS = ${JSON.stringify(bank.POOL_IDS)};`,
  `export const ORIGINAL_POOL_IDS = ${JSON.stringify(bank.ORIGINAL_POOL_IDS)};`,
  `export const PUZZLE_META = ${JSON.stringify(bank.PUZZLE_META)};`,
  'const puzzleById = new Map([...PUZZLES, ...ARCHIVE_PUZZLES].map((entry) => [entry.id, entry]));',
  'export const getPuzzle = (id) => puzzleById.get(id);',
  'export const registerPuzzle = (puzzle) => { puzzleById.set(puzzle.id, puzzle); };',
].join('\n');

const modulePlugin = (name, matches, contents) => ({
  name,
  enforce: 'pre',
  resolveId: (source) => matches(source) ? '\0' + name : undefined,
  load: (id) => id === '\0' + name ? contents : undefined,
});

await build({
  define: { 'import.meta.env.VITE_ZILLION_API': '"1"' },
  plugins: [modulePlugin('zillion-public-catalog', (source) => /\/data\/puzzles$/.test(source), catalog)],
});

const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

const assets = [];
async function collect(directory, prefix = '') {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const file = join(directory, entry.name);
    const webPath = prefix + '/' + entry.name;
    if (entry.isDirectory()) {
      await collect(file, webPath);
    } else {
      const type = contentTypes[extname(entry.name)] ?? 'application/octet-stream';
      assets.push([webPath, { type, body: (await readFile(file)).toString('base64') }]);
    }
  }
}

await collect(output);
await build({
  configFile: false,
  plugins: [modulePlugin('zillion-ui-assets', (source) => source === './static-assets', `export const assets = new Map(${JSON.stringify(assets)});`)],
  build: {
    lib: { entry: resolve(root, 'server/index.ts'), formats: ['es'], fileName: () => 'index.js' },
    outDir: resolve(output, 'server'),
    emptyOutDir: false,
    minify: true,
    target: 'es2023',
  },
});
await mkdir(resolve(output, '.openai'), { recursive: true });
await writeFile(resolve(output, '.openai/hosting.json'), await readFile(resolve(root, '.openai/hosting.json')));
