import { createReadStream, existsSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { Readable } from 'node:stream';

const host = '127.0.0.1';
const port = Number(process.env.ZILLION_PORT ?? 4173);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('Set ZILLION_PORT to a port number between 1 and 65535.');
}
const origin = `http://${host}:${port}`;
const manifest = JSON.parse(await readFile(new URL('./server/question-bank/shards.json', import.meta.url), 'utf8'));
const files = new Map(manifest.shards.map(({ key, size }, index) => [
  key, { url: new URL(`./question-bank-data/shard-${index}.bin`, import.meta.url), size },
]));

// The local adapter serves the same immutable byte ranges as the hosted R2 bucket.
for (const { url, size } of files.values()) {
  if (!existsSync(url) || (await stat(url)).size !== size) {
    throw new Error(`Question bank file missing or damaged. Extract the whole ZIP again. ${url.pathname}`);
  }
}

const bucket = {
  async head(key) {
    if (key === manifest.readyKey) return { size: 5 };
    const file = files.get(key);
    return file ? { size: file.size } : null;
  },
  async get(key, { range: { offset, length } }) {
    const file = files.get(key);
    if (!file || !Number.isSafeInteger(offset) || !Number.isSafeInteger(length) ||
        offset < 0 || length < 1 || offset + length > file.size) return null;
    const stream = createReadStream(file.url, { start: offset, end: offset + length - 1 });
    return { body: Readable.toWeb(stream) };
  },
};

const { default: worker } = await import('./dist/server/index.js');
const server = createServer(async (incoming, outgoing) => {
  try {
    const url = new URL(incoming.url, origin);
    if (url.origin !== origin || incoming.headers.host !== `${host}:${port}`) {
      outgoing.writeHead(400).end('Open the address printed in the terminal.');
      return;
    }
    if (url.pathname.startsWith('/api/catalog-install/')) {
      outgoing.writeHead(405).end('The bundled question bank is read-only.');
      return;
    }
    const method = incoming.method;
    const init = { method, headers: incoming.headers };
    if (method !== 'GET' && method !== 'HEAD') {
      init.body = Readable.toWeb(incoming);
      init.duplex = 'half';
    }
    const response = await worker.fetch(new Request(url, init), { BUCKET: bucket });
    outgoing.writeHead(response.status, Object.fromEntries(response.headers));
    if (response.body) Readable.fromWeb(response.body).pipe(outgoing);
    else outgoing.end();
  } catch (error) {
    console.error(error.message);
    if (!outgoing.headersSent) outgoing.writeHead(500);
    outgoing.end('Zillion could not serve that request.');
  }
});

server.on('error', (error) => {
  console.error(error.code === 'EADDRINUSE'
    ? `Port ${port} is busy. Set ZILLION_PORT to a free port and try again.`
    : error.message);
  process.exitCode = 1;
});
server.listen(port, host, () => console.log(`Zillion is ready at ${origin}/`));
