import { FallbackSource, PterodactylSource, SftpSource, type TownySource } from './source.js'

/**
 * Secret lookup: the platform injects secrets as SECRET_<NAME>; local runs may
 * use bare names. Secrets exist only in this process — never in the client bundle.
 */
function env(...names: string[]): string | undefined {
  for (const name of names) {
    const value = process.env[name]
    if (value !== undefined && value !== '') return value
  }
  return undefined
}

export interface Config {
  port: number
  mcHost: string
  mcPort: number
  pingTimeoutMs: number
  townsCacheTtlMs: number
  statusCacheTtlMs: number
  distDir: string | null
}

export function loadConfig(): Config {
  return {
    port: Number(env('PORT', '8787') ?? 8787),
    mcHost: env('MC_PING_HOST') ?? 'mc.nexland.cc',
    mcPort: Number(env('MC_PING_PORT') ?? 25565),
    pingTimeoutMs: Number(env('MC_PING_TIMEOUT_MS') ?? 5000),
    townsCacheTtlMs: Number(env('TOWNS_CACHE_TTL_MS') ?? 10 * 60 * 1000),
    statusCacheTtlMs: Number(env('STATUS_CACHE_TTL_MS') ?? 60 * 1000),
    distDir: env('PWA_DIST_DIR') ?? null,
  }
}

export function createSource(): TownySource | null {
  const sftpHost = env('SECRET_SFTP_HOST', 'SFTP_HOST')
  const sftpUser = env('SECRET_SFTP_USER', 'SFTP_USER')
  const sftpPassword = env('SECRET_SFTP_PASSWORD', 'SFTP_PASSWORD')
  const pterodactylKey = env('SECRET_PTERODACTYL_API_KEY', 'PTERODACTYL_API_KEY')

  let sftp: SftpSource | null = null
  if (sftpHost !== undefined && sftpUser !== undefined && sftpPassword !== undefined) {
    const sftpPort = Number(env('SECRET_SFTP_PORT', 'SFTP_PORT') ?? 22)
    sftp = new SftpSource(sftpHost, sftpPort, sftpUser, sftpPassword)
  }

  let pterodactyl: PterodactylSource | null = null
  if (pterodactylKey !== undefined) {
    const baseUrl = env('PTERODACTYL_URL') ?? 'https://control.play2go.cloud'
    const serverId = env('PTERODACTYL_SERVER_ID') ?? 'ef50a4b3'
    pterodactyl = new PterodactylSource(baseUrl, pterodactylKey, serverId)
  }

  if (sftp !== null && pterodactyl !== null) return new FallbackSource(sftp, pterodactyl)
  if (sftp !== null) return sftp
  if (pterodactyl !== null) return pterodactyl
  return null
}
