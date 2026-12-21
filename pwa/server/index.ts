import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { extname, join, normalize } from 'node:path'
import { TtlCache } from './cache.js'
import { loadConfig, createSource } from './config.js'
import { collectTowns } from './towny.js'
import { readServerStatus } from './status.js'
import type { NewsItem, NewsPayload, TownsPayload } from './types.js'

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(body))
}

function loadNews(): NewsItem[] {
  const path = join(import.meta.dirname, 'news.json')
  if (!existsSync(path)) return []
  const parsed: unknown = JSON.parse(readFileSync(path, 'utf8'))
  if (!Array.isArray(parsed)) throw new Error('news.json: expected an array')
  const items: NewsItem[] = []
  for (const row of parsed) {
    if (typeof row !== 'object' || row === null) throw new Error('news.json: expected objects')
    const { id, date, title, body } = row as Record<string, unknown>
    if (typeof id !== 'string' || typeof date !== 'string' || typeof title !== 'string' || typeof body !== 'string') {
      throw new Error('news.json: each item needs string id, date, title, body')
    }
    items.push({ id, date, title, body })
  }
  return items
}

const news: NewsPayload = { fetchedAt: Date.now(), items: loadNews() }

function serveStatic(distDir: string, path: string, res: ServerResponse): void {
  const relative = path === '/' ? '/index.html' : path
  const resolved = normalize(join(distDir, relative))
  if (!resolved.startsWith(distDir)) {
    res.writeHead(403).end()
    return
  }
  const filePath = existsSync(resolved) && statSync(resolved).isFile() ? resolved : join(distDir, 'index.html')
  const mime = MIME[extname(filePath)] ?? 'application/octet-stream'
  res.writeHead(200, { 'Content-Type': mime })
  createReadStream(filePath).pipe(res)
}

async function main(): Promise<void> {
  const config = loadConfig()
  const source = createSource()

  const statusCache = new TtlCache(config.statusCacheTtlMs, () =>
    readServerStatus(config.mcHost, config.mcPort, config.pingTimeoutMs),
  )

  let townsCache: TtlCache<TownsPayload> | null = null
  if (source !== null) {
    townsCache = new TtlCache(config.townsCacheTtlMs, async () => {
      try {
        return await collectTowns(source)
      } finally {
        await source.close()
      }
    })
  } else {
    console.warn('collector: no data source configured (set SECRET_SFTP_* or SECRET_PTERODACTYL_API_KEY)')
  }

  const server = createServer((req: IncomingMessage, res: ServerResponse) => {
    const path = (req.url ?? '/').split('?')[0] ?? '/'
    if (path === '/api/status') {
      statusCache
        .get()
        .then(({ data }) => sendJson(res, 200, data))
        .catch((error: unknown) => sendJson(res, 502, { error: String(error) }))
      return
    }
    if (path === '/api/towns') {
      if (townsCache === null) {
        sendJson(res, 503, { error: 'data source is not configured' })
        return
      }
      townsCache
        .get()
        .then(({ data }) => sendJson(res, 200, data))
        .catch((error: unknown) => sendJson(res, 502, { error: String(error) }))
      return
    }
    if (path === '/api/news') {
      sendJson(res, 200, news)
      return
    }
    if (path === '/healthz') {
      sendJson(res, 200, { ok: true })
      return
    }
    if (config.distDir !== null) {
      serveStatic(config.distDir, path, res)
      return
    }
    res.writeHead(404).end()
  })

  server.listen(config.port, () => {
    console.log(`collector listening on :${config.port} (source: ${source?.kind ?? 'none'})`)
  })
}

main().catch((error: unknown) => {
  console.error('collector failed to start:', error)
  process.exit(1)
})
