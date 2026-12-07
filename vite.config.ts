import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { open, readFile } from 'node:fs/promises'
import { Readable } from 'node:stream'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

interface ShardPlan {
  readyKey: string
  shards: { key: string; size: number }[]
}

async function folderBucket(root: URL) {
  const plan = JSON.parse(await readFile(new URL('server/question-bank/shards.json', root), 'utf8')) as ShardPlan
  const files = new Map(plan.shards.map(({ key, size }, index) => [key, { url: new URL(`question-bank-data/shard-${index}.bin`, root), size }]))
  return {
    async head(key: string) {
      if (key === plan.readyKey) return { size: 5 }
      const file = files.get(key)
      return file ? { size: file.size } : null
    },
    async get(key: string, { range: { offset, length } }: { range: { offset: number; length: number } }) {
      const file = files.get(key)
      if (!file || offset < 0 || length < 1 || offset + length > file.size) return null
      const handle = await open(file.url)
      try {
        const bytes = new Uint8Array(length)
        await handle.read(bytes, 0, length, offset)
        return { body: new Blob([bytes]).stream() }
      } finally {
        await handle.close()
      }
    },
    async put() {
      throw new Error('The local question bank is read-only.')
    },
  }
}

function localScoring(): Plugin {
  return {
    name: 'zillion-local-scoring',
    apply: 'serve',
    configureServer(server) {
      const bucket = folderBucket(new URL('./', import.meta.url))
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api/')) return next()
        try {
          const { default: worker } = await server.ssrLoadModule('/server/index.ts')
          const url = new URL(req.url, `http://${req.headers.host}`)
          const init: RequestInit & { duplex?: 'half' } = { method: req.method, headers: req.headers as Record<string, string> }
          if (req.method !== 'GET' && req.method !== 'HEAD') {
            init.body = Readable.toWeb(req) as ReadableStream
            init.duplex = 'half'
          }
          const response: Response = await worker.fetch(new Request(url, init), { BUCKET: await bucket })
          res.writeHead(response.status, Object.fromEntries(response.headers))
          res.end(Buffer.from(await response.arrayBuffer()))
        } catch (error) {
          next(error)
        }
      })
    },
  }
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), ...(mode === 'development' ? [localScoring()] : [])],
  define: mode === 'development' ? { 'import.meta.env.VITE_ZILLION_API': '"1"' } : {},
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
  },
}))
