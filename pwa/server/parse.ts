/**
 * Pure parsers for Towny flat files and Essentials userdata.
 * Towny stores key=value lines; blank lines and [section] headers are ignored.
 */

export type KeyValue = Record<string, string>

export function parseKeyValue(text: string): KeyValue {
  const out: KeyValue = {}
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (trimmed === '' || trimmed.startsWith('[')) continue
    const eq = trimmed.indexOf('=')
    if (eq === -1) continue
    out[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim()
  }
  return out
}

function num(value: string | undefined): number | null {
  if (value === undefined) return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

function bool(value: string | undefined): boolean {
  return value === 'true'
}

export interface TownRaw {
  uuid: string
  name: string
  mayorName: string
  registered: number | null
  homeBlock: string | null
  open: boolean
  isPublic: boolean
  townBoard: string
  purchasedBlocks: number
  bonusBlocks: number
}

export function parseTownFile(uuid: string, text: string): TownRaw | null {
  const kv = parseKeyValue(text)
  const name = kv['name']
  if (!name) return null
  return {
    uuid,
    name,
    mayorName: kv['mayorName'] ?? '',
    registered: num(kv['registered']),
    homeBlock: kv['homeBlock'] ?? null,
    open: bool(kv['open']),
    isPublic: bool(kv['public']),
    townBoard: kv['townBoard'] ?? '',
    purchasedBlocks: num(kv['purchasedBlocks']) ?? 0,
    bonusBlocks: num(kv['bonusBlocks']) ?? 0,
  }
}

export interface ResidentRaw {
  uuid: string
  name: string
  town: string | null
  ranks: string[]
  registered: number | null
  lastOnline: number | null
}

export function parseResidentFile(uuid: string, text: string): ResidentRaw | null {
  const kv = parseKeyValue(text)
  const name = kv['name']
  if (!name) return null
  const ranks = (kv['town-ranks'] ?? '')
    .split(',')
    .map((r) => r.trim())
    .filter((r) => r !== '')
  const town = kv['town'] ?? null
  return {
    uuid,
    name,
    town: town === '' ? null : town,
    ranks,
    registered: num(kv['registered']),
    lastOnline: num(kv['lastOnline']),
  }
}

/** Townblock .data files are key=value too; the town field names the owner. */
export function parseTownblockOwner(text: string): string | null {
  const kv = parseKeyValue(text)
  const town = kv['town']
  return town ? town : null
}

export interface EssentialsAccount {
  isNpc: boolean
  accountName: string | null
  money: number | null
}

export function parseEssentialsFile(text: string): EssentialsAccount {
  const accountName = /^last-account-name:\s*(.+)$/m.exec(text)?.[1]?.trim() ?? null
  const moneyRaw = /^money:\s*'?([\d.]+)'?\s*$/m.exec(text)?.[1] ?? null
  return {
    isNpc: /^npc:\s*true$/m.test(text),
    accountName,
    money: moneyRaw === null ? null : Number(moneyRaw),
  }
}

export function parseNews(text: string): unknown {
  return JSON.parse(text)
}
