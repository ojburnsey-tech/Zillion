import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';

const root = resolve(import.meta.dirname, '..');
const target = resolve(root, process.argv[2] ?? 'dist-static', 'bank');
const plan = JSON.parse(await readFile(resolve(root, 'server/question-bank/shards.json'), 'utf8'));
const archive = JSON.parse(await readFile(resolve(root, 'src/data/archive.json'), 'utf8'));
const shards = await Promise.all(plan.shards.map((_, index) => readFile(resolve(root, `question-bank-data/shard-${index}.bin`))));

await rm(target, { recursive: true, force: true });
await mkdir(target, { recursive: true });
const PACK_LIMIT = 200_000;
const index = {};
let pack = {};
let packBytes = 0;
let packCount = 0;
let bytes = 0;
const flush = async () => {
  if (packBytes === 0) return;
  await writeFile(resolve(target, `p${packCount}.json`), JSON.stringify(pack));
  packCount += 1;
  pack = {};
  packBytes = 0;
};
for (const [position, [id]] of archive.questions.entries()) {
  const [shard, offset, length] = plan.offsets[position];
  const rows = JSON.parse(gunzipSync(shards[shard].subarray(offset, offset + length)).toString('utf8'));
  const groups = [];
  const facts = {};
  rows.forEach(([name, score, fact], answer) => {
    const last = groups.at(-1);
    if (last && last[0] === score) last[1].push(name);
    else groups.push([score, [name]]);
    if (fact) facts[answer] = fact;
  });
  const file = Object.keys(facts).length ? { g: groups, f: facts } : { g: groups };
  const size = Buffer.byteLength(JSON.stringify(file));
  if (packBytes > 0 && packBytes + size > PACK_LIMIT) await flush();
  pack[id] = file;
  packBytes += size;
  bytes += size;
  index[id] = packCount;
}
await flush();
await writeFile(resolve(target, 'index.json'), JSON.stringify(index));
console.log(`Wrote ${archive.questions.length} prompts in ${packCount} answer files (${(bytes / 1e6).toFixed(1)} MB) to ${target}`);
