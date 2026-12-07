import { open, readFile } from 'node:fs/promises';
import worker from '../server/index.js';

const bankFolder = new URL('../bank/', import.meta.url);
const plan = JSON.parse(await readFile(new URL('shards.json', bankFolder), 'utf8'));
const files = new Map(plan.shards.map(({ key, size }, index) => [key, { url: new URL(`shard-${index}.bin`, bankFolder), size }]));

const bucket = {
  async head(key) {
    if (key === plan.readyKey) return { size: 5 };
    const file = files.get(key);
    return file ? { size: file.size } : null;
  },
  async get(key, { range: { offset, length } }) {
    const file = files.get(key);
    if (!file || !Number.isSafeInteger(offset) || !Number.isSafeInteger(length) || offset < 0 || length < 1 || offset + length > file.size) return null;
    const handle = await open(file.url);
    try {
      const bytes = new Uint8Array(length);
      await handle.read(bytes, 0, length, offset);
      return { body: new ReadableStream({ start(controller) { controller.enqueue(bytes); controller.close(); } }) };
    } finally {
      await handle.close();
    }
  },
  async put() {
    throw new Error('The question bank is read-only on this host.');
  },
};

export default {
  async fetch(request) {
    if (new URL(request.url).pathname.startsWith('/api/catalog-install/')) {
      return new Response('The question bank is read-only on this host.', { status: 405 });
    }
    return worker.fetch(request, { BUCKET: bucket });
  },
};
