import SftpClient from 'ssh2-sftp-client'

export interface RemoteFileInfo {
  name: string
  isFile: boolean
}

/**
 * Read-only view over the game server's filesystem. Both implementations
 * perform only list/read operations — nothing ever writes back.
 */
export interface TownySource {
  readonly kind: 'sftp' | 'pterodactyl'
  listDir(dir: string): Promise<RemoteFileInfo[]>
  readFile(path: string): Promise<string>
  close(): Promise<void>
}

export async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length)
  let next = 0
  async function worker(): Promise<void> {
    while (next < items.length) {
      const index = next++
      results[index] = await fn(items[index])
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return results
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

/** The file vanished or its signed URL expired twice — treat as absent. */
class DownloadGone extends Error {}

export class SftpSource implements TownySource {
  readonly kind = 'sftp' as const
  private client: InstanceType<typeof SftpClient> | null = null
  private connecting: Promise<InstanceType<typeof SftpClient>> | null = null

  constructor(
    private readonly host: string,
    private readonly port: number,
    private readonly username: string,
    private readonly password: string,
  ) {}

  private async getClient(): Promise<InstanceType<typeof SftpClient>> {
    if (this.client !== null) return this.client
    this.connecting ??= (async () => {
      const client = new SftpClient()
      await client.connect({
        host: this.host,
        port: this.port,
        username: this.username,
        password: this.password,
        readyTimeout: 20000,
      })
      return client
    })()
    try {
      this.client = await this.connecting
      return this.client
    } catch (error) {
      this.connecting = null
      throw error
    }
  }

  async listDir(dir: string): Promise<RemoteFileInfo[]> {
    const client = await this.getClient()
    const listing = await client.list(dir)
    return listing
      .filter((f) => f.type === '-' || f.type === 'd')
      .map((f) => ({ name: f.name, isFile: f.type === '-' }))
  }

  async readFile(path: string): Promise<string> {
    const client = await this.getClient()
    const buffer = await client.get(path)
    return buffer.toString('utf8')
  }

  async close(): Promise<void> {
    if (this.client !== null) {
      await this.client.end()
      this.client = null
      this.connecting = null
    }
  }
}

export class PterodactylSource implements TownySource {
  readonly kind = 'pterodactyl' as const

  constructor(
    private readonly baseUrl: string,
    private readonly apiKey: string,
    private readonly serverId: string,
  ) {}

  /** The panel rate-limits bursts (HTTP 429); back off and retry those. */
  private async fetchWithRetry(url: string, headers: Record<string, string>): Promise<Response> {
    for (let attempt = 0; ; attempt++) {
      const res = await fetch(url, { headers, signal: AbortSignal.timeout(30000) })
      if (res.ok) return res
      const retryable = res.status === 429 || res.status >= 500
      if (!retryable || attempt >= 4) throw new Error(`HTTP ${res.status} for ${url.split('?')[0] ?? url}`)
      const retryAfter = Number(res.headers.get('retry-after'))
      const delayMs =
        Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 1000 * 2 ** attempt
      await sleep(delayMs)
    }
  }

  private async api(path: string): Promise<unknown> {
    const res = await this.fetchWithRetry(
      `${this.baseUrl}/api/client/servers/${this.serverId}${path}`,
      { Authorization: `Bearer ${this.apiKey}`, Accept: 'application/json' },
    )
    return res.json() as Promise<unknown>
  }

  private async download(path: string): Promise<string> {
    try {
      return await this.downloadOnce(path)
    } catch (error) {
      if (!(error instanceof DownloadGone)) throw error
      // Signed download tokens are short-lived/single-use; a fresh token may still work.
      return this.downloadOnce(path)
    }
  }

  private async downloadOnce(path: string): Promise<string> {
    const body = (await this.api(`/files/download?file=${encodeURIComponent(path)}`)) as {
      attributes?: { url?: string }
    }
    const url = body.attributes?.url
    if (typeof url !== 'string') throw new Error(`Pterodactyl download: no url for ${path}`)
    const res = await this.fetchWithRetry(url, { Accept: 'application/json' })
    if (res.status === 404) throw new DownloadGone(path)
    return res.text()
  }

  async listDir(dir: string): Promise<RemoteFileInfo[]> {
    const body = (await this.api(`/files/list?directory=${encodeURIComponent(dir)}`)) as {
      data?: Array<{ attributes?: { name?: string; is_file?: boolean } }>
    }
    const rows = body.data ?? []
    return rows
      .map((row) => row.attributes)
      .filter((a): a is { name: string; is_file: boolean } =>
        typeof a?.name === 'string' && typeof a?.is_file === 'boolean',
      )
      .map((a) => ({ name: a.name, isFile: a.is_file }))
  }

  async readFile(path: string): Promise<string> {
    return this.download(path)
  }

  async close(): Promise<void> {}
}

/**
 * Prefers SFTP (fast bulk reads) but permanently switches to the fallback
 * source when the primary fails — the panel may move the SFTP endpoint
 * (it did: the stored host stopped resolving after the 21.12 wipe).
 */
export class FallbackSource implements TownySource {
  kind: 'sftp' | 'pterodactyl'
  private readonly fallback: TownySource | null
  private active: TownySource

  constructor(
    private readonly primary: TownySource,
    fallback: TownySource | null,
  ) {
    this.active = primary
    this.fallback = fallback
    this.kind = primary.kind
  }

  private async call<T>(fn: (source: TownySource) => Promise<T>): Promise<T> {
    const started = this.active
    try {
      return await fn(started)
    } catch (error) {
      if (started !== this.primary || this.fallback === null) throw error
      if (this.active !== this.fallback) {
        // First failure of the primary: switch for good. Concurrent callers
        // that started on the primary land here too and retry on the fallback.
        console.warn(`source ${this.primary.kind} failed, switching to ${this.fallback.kind}:`, error)
        await this.primary.close().catch(() => undefined)
        this.active = this.fallback
        this.kind = this.fallback.kind
      }
      return fn(this.active)
    }
  }

  listDir(dir: string): Promise<RemoteFileInfo[]> {
    return this.call((source) => source.listDir(dir))
  }

  readFile(path: string): Promise<string> {
    return this.call((source) => source.readFile(path))
  }

  async close(): Promise<void> {
    await this.active.close()
    if (this.fallback !== null && this.fallback !== this.active) await this.fallback.close()
  }
}
