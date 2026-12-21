/**
 * API contract of the collector (server/types.ts is the source of truth —
 * duplicated here as a stable snapshot; the collector is read-only JSON).
 */

export interface Resident {
  name: string
  ranks: string[]
  registered: number | null
  lastOnline: number | null
  inTown: boolean
}

export interface Town {
  uuid: string
  name: string
  mayor: string
  registered: number | null
  homeBlock: string | null
  open: boolean
  isPublic: boolean
  townBoard: string
  purchasedBlocks: number
  bonusBlocks: number
  claimsUsed: number
  bank: number | null
  residents: Resident[]
}

export interface TownsPayload {
  fetchedAt: number
  source: 'sftp' | 'pterodactyl'
  totalClaimed: number
  towns: Town[]
}

export interface ServerStatus {
  online: boolean
  playersOnline: number
  playersMax: number
  motd: string
  version: string | null
  latencyMs: number
  fetchedAt: number
}

export interface NewsItem {
  id: string
  date: string
  title: string
  body: string
}

export interface NewsPayload {
  fetchedAt: number
  items: NewsItem[]
}
