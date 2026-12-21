import { mapWithConcurrency, type RemoteFileInfo, type TownySource } from './source.js'
import {
  parseEssentialsFile,
  parseResidentFile,
  parseTownFile,
  parseTownblockOwner,
} from './parse.js'
import type { Resident, Town, TownsPayload } from './types.js'

const TOWNS_DIR = '/plugins/Towny/data/towns'
const RESIDENTS_DIR = '/plugins/Towny/data/residents'
const TOWNBLOCKS_DIR = '/plugins/Towny/data/townblocks'
const ESSENTIALS_DIR = '/plugins/Essentials/userdata'
/** The panel rate-limits bursts, so keep the HTTP source gentler than SFTP. */
const CONCURRENCY: Record<TownySource['kind'], number> = { sftp: 16, pterodactyl: 8 }

const TOWN_BANK_PREFIX = 'town-'

/**
 * Best-effort snapshot: a file that disappears or fails to download mid-scan
 * is skipped, the rest of the payload stays intact. Directory listings are
 * the only fatal failures — without them there is nothing to show.
 */
function safeRead(source: TownySource, path: string): Promise<string | null> {
  return source.readFile(path).catch((error: unknown) => {
    console.warn(`skip ${path}:`, error instanceof Error ? error.message : error)
    return null
  })
}

export async function collectTowns(source: TownySource): Promise<TownsPayload> {
  const limit = CONCURRENCY[source.kind]

  const [townFiles, residentFiles, worldDirs, essentialsFiles] = await Promise.all([
    source.listDir(TOWNS_DIR),
    source.listDir(RESIDENTS_DIR),
    source
      .listDir(TOWNBLOCKS_DIR)
      .catch((error: unknown) => {
        console.warn('townblocks listing unavailable:', error instanceof Error ? error.message : error)
        return [] as RemoteFileInfo[]
      }),
    source
      .listDir(ESSENTIALS_DIR)
      .catch((error: unknown) => {
        console.warn('essentials listing unavailable:', error instanceof Error ? error.message : error)
        return [] as RemoteFileInfo[]
      }),
  ])

  const townNames = townFiles.filter((f) => f.isFile && f.name.endsWith('.txt'))
  const residentNames = residentFiles.filter((f) => f.isFile && f.name.endsWith('.txt'))

  const townTexts = (
    await mapWithConcurrency(townNames, limit, (f) =>
      safeRead(source, `${TOWNS_DIR}/${f.name}`).then((text) => ({ uuid: stripTxt(f.name), text })),
    )
  ).filter((raw): raw is { uuid: string; text: string } => raw.text !== null)

  const residentTexts = (
    await mapWithConcurrency(residentNames, limit, (f) =>
      safeRead(source, `${RESIDENTS_DIR}/${f.name}`).then((text) => ({ uuid: stripTxt(f.name), text })),
    )
  ).filter((raw): raw is { uuid: string; text: string } => raw.text !== null)

  // Townblock .data files are per-world; each names its owning town uuid.
  const worlds = worldDirs.filter((d) => !d.isFile)
  const townblockFiles = await mapWithConcurrency(worlds, 4, async (w) => {
    const files = await source.listDir(`${TOWNBLOCKS_DIR}/${w.name}`)
    return files.filter((f) => f.isFile && f.name.endsWith('.data')).map((f) => `${w.name}/${f.name}`)
  }).then((lists) => lists.flat())

  const townblockOwners = await mapWithConcurrency(townblockFiles, limit, (rel) =>
    safeRead(source, `${TOWNBLOCKS_DIR}/${rel}`).then((text) => (text === null ? null : parseTownblockOwner(text))),
  )

  // Town banks live in Essentials NPC accounts (username town-<TownName>).
  // Essentials derives the NPC uuid from the town uuid (one group differs),
  // so scan candidate files first and only fall back to a full scan when
  // some town still lacks a bank.
  const towns = townTexts
    .map((raw) => parseTownFile(raw.uuid, raw.text))
    .filter((town): town is NonNullable<typeof town> => town !== null)
  const allEssentials = essentialsFiles.filter((f) => f.isFile && f.name.endsWith('.yml')).map((f) => f.name)
  const candidates = essentialsCandidates(towns.map((t) => t.uuid), allEssentials)
  const banks = await readTownBanks(source, limit, candidates)

  const stillMissing = towns.filter((t) => !banks.has(`${TOWN_BANK_PREFIX}${t.name}`))
  if (stillMissing.length > 0) {
    const candidatesSet = new Set(candidates)
    const rest = allEssentials.filter((name) => !candidatesSet.has(name))
    for (const [account, money] of await readTownBanks(source, limit, rest)) {
      banks.set(account, money)
    }
  }

  const residentsByTown = new Map<string, Resident[]>()
  for (const raw of residentTexts) {
    const resident = parseResidentFile(raw.uuid, raw.text)
    if (resident === null || resident.town === null) continue
    const bucket = residentsByTown.get(resident.town) ?? []
    bucket.push({
      name: resident.name,
      ranks: resident.ranks,
      registered: resident.registered,
      lastOnline: resident.lastOnline,
      inTown: true,
    })
    residentsByTown.set(resident.town, bucket)
  }

  const claimsByTown = new Map<string, number>()
  for (const owner of townblockOwners) {
    if (owner === null) continue
    claimsByTown.set(owner, (claimsByTown.get(owner) ?? 0) + 1)
  }

  const payloadTowns: Town[] = towns.map((town) => ({
    uuid: town.uuid,
    name: town.name,
    mayor: town.mayorName,
    registered: town.registered,
    homeBlock: town.homeBlock,
    open: town.open,
    isPublic: town.isPublic,
    townBoard: town.townBoard,
    purchasedBlocks: town.purchasedBlocks,
    bonusBlocks: town.bonusBlocks,
    claimsUsed: claimsByTown.get(town.uuid) ?? 0,
    bank: banks.get(`${TOWN_BANK_PREFIX}${town.name}`) ?? null,
    residents: (residentsByTown.get(town.uuid) ?? []).sort((a, b) => a.name.localeCompare(b.name)),
  }))
  payloadTowns.sort((a, b) => b.residents.length - a.residents.length || a.name.localeCompare(b.name))

  return {
    fetchedAt: Date.now(),
    source: source.kind,
    totalClaimed: townblockOwners.filter((o) => o !== null).length,
    towns: payloadTowns,
  }
}

async function readTownBanks(
  source: TownySource,
  limit: number,
  fileNames: string[],
): Promise<Map<string, number>> {
  const accounts = await mapWithConcurrency(fileNames, limit, async (name) => {
    const text = await safeRead(source, `${ESSENTIALS_DIR}/${name}`)
    if (text === null) return null
    const parsed = parseEssentialsFile(text)
    return parsed.isNpc && parsed.accountName !== null && parsed.money !== null
      ? ([parsed.accountName, parsed.money] as const)
      : null
  })
  return new Map(accounts.filter((a): a is readonly [string, number] => a !== null))
}

/** Essentials town-NPC uuids mirror the town uuid except one group. */
function essentialsCandidates(townUuids: string[], fileNames: string[]): string[] {
  const townGroups = townUuids
    .map((uuid) => uuid.split('-'))
    .filter((groups) => groups.length === 5)
  return fileNames.filter((name) => {
    const groups = name.replace(/\.yml$/, '').split('-')
    if (groups.length !== 5) return false
    return townGroups.some(
      (t) =>
        t[0] === groups[0] &&
        t[1] === groups[1] &&
        t[2] !== groups[2] &&
        t[3] === groups[3] &&
        t[4] === groups[4],
    )
  })
}

function stripTxt(name: string): string {
  return name.replace(/\.txt$/, '')
}
