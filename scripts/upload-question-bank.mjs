import { readFile } from 'node:fs/promises';

const site = process.argv[2];
if (!site) {
  console.error('Usage: node scripts/upload-question-bank.mjs https://your-zillion-site');
  process.exit(1);
}

const plan = JSON.parse(await readFile(new URL('../server/question-bank/shards.json', import.meta.url), 'utf8'));
for (const [index, shard] of plan.shards.entries()) {
  const body = await readFile(new URL(`../question-bank-data/shard-${index}.bin`, import.meta.url));
  if (body.length !== shard.size) throw new Error(`question-bank-data/shard-${index}.bin is the wrong size. Rebuild the question bank.`);
  const response = await fetch(new URL(`/api/catalog-install/${index}`, site), {
    method: 'PUT',
    headers: { 'Content-Type': 'application/octet-stream', 'Content-Length': String(body.length) },
    body,
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`File ${index + 1} of ${plan.shards.length} was rejected: ${result.error ?? response.status}`);
  console.log(`Uploaded file ${index + 1} of ${plan.shards.length}${result.ready ? ' · question bank ready' : ''}`);
}
