import { cp, mkdir, readdir, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const target = resolve(root, 'vercel-site');
const dist = resolve(root, 'dist');

if (!existsSync(resolve(dist, 'server/index.js'))) throw new Error('Run npm run build first.');

await rm(target, { recursive: true, force: true });
await cp(resolve(root, 'deploy/vercel'), target, { recursive: true });
await mkdir(resolve(target, 'public'), { recursive: true });
for (const entry of await readdir(dist, { withFileTypes: true })) {
  if (entry.name === 'server' || entry.name === '.openai') continue;
  await cp(resolve(dist, entry.name), resolve(target, 'public', entry.name), { recursive: true });
}
await mkdir(resolve(target, 'server'), { recursive: true });
await cp(resolve(dist, 'server/index.js'), resolve(target, 'server/index.js'));
await mkdir(resolve(target, 'bank'), { recursive: true });
await cp(resolve(root, 'server/question-bank/shards.json'), resolve(target, 'bank/shards.json'));
for (const name of await readdir(resolve(root, 'question-bank-data'))) {
  if (name.endsWith('.bin')) await cp(resolve(root, 'question-bank-data', name), resolve(target, 'bank', name));
}
console.log('Ready to publish: cd vercel-site, then npx vercel --prod');
