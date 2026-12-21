import assert from 'node:assert/strict'
import { collectTowns } from './towny.js'
import type { TownySource, RemoteFileInfo } from './source.js'
import {
  parseEssentialsFile,
  parseKeyValue,
  parseResidentFile,
  parseTownFile,
  parseTownblockOwner,
} from './parse.js'

// Fixtures captured from the real server files on 21.12.2026 (pre-wipe).
const TOWN_TEST1 = `name=Test1
uuid=05f5eb10-17f8-4bd0-9fbf-cf345a71eba3
mayor=446f156d-cbe7-3996-811a-62b0a2b00741
mayorName=Ne1Rae
townBoard=/town set board [msg]
purchasedBlocks=1000
bonusBlocks=16
open=false
public=true
registered=1797622079510
homeBlock=world,499,-594
`
const TOWN_TEST2 = `name=Test_2
uuid=49835fb1-2caf-40c7-a875-d74182e98469
mayorName=Magaklut
purchasedBlocks=500
bonusBlocks=0
open=true
public=false
registered=1797622080123
homeBlock=world,503,-595
`
const RESIDENT_MAYOR = `name=Ne1Rae
town=05f5eb10-17f8-4bd0-9fbf-cf345a71eba3
lastOnline=1797677100000
registered=1797622000000
town-ranks=mayor,founder
`
const RESIDENT_PLAIN = `name=TonyRound
lastOnline=1797677181944
registered=1797677158978
`
const TOWNBLOCK_OWNED = `name=
price=-1.0
town=05f5eb10-17f8-4bd0-9fbf-cf345a71eba3
type=Default
`
const TOWNBLOCK_WILDERNESS = `name=
price=-1.0
town=
`
const ESSENTIALS_BANK = `npc: true
last-account-name: town-Test1
money: '75715.0'
`

function fixtureSource(): TownySource {
  const files = new Map<string, string>([
    ['/plugins/Towny/data/towns/05f5eb10-17f8-4bd0-9fbf-cf345a71eba3.txt', TOWN_TEST1],
    ['/plugins/Towny/data/towns/49835fb1-2caf-40c7-a875-d74182e98469.txt', TOWN_TEST2],
    ['/plugins/Towny/data/residents/446f156d-cbe7-3996-811a-62b0a2b00741.txt', RESIDENT_MAYOR],
    ['/plugins/Towny/data/residents/3a355d98-1709-350f-92ff-91c5056646ee.txt', RESIDENT_PLAIN],
    ['/plugins/Towny/data/townblocks/world/491_-584_16.data', TOWNBLOCK_OWNED],
    ['/plugins/Towny/data/townblocks/world/491_-585_16.data', TOWNBLOCK_OWNED],
    ['/plugins/Towny/data/townblocks/world/491_-586_16.data', TOWNBLOCK_WILDERNESS],
    ['/plugins/Essentials/userdata/05f5eb10-17f8-20d0-9fbf-cf345a71eba3.yml', ESSENTIALS_BANK],
  ])
  const dirIndex = new Map<string, RemoteFileInfo[]>([
    ['/plugins/Towny/data/towns', [{ name: '05f5eb10-17f8-4bd0-9fbf-cf345a71eba3.txt', isFile: true }, { name: '49835fb1-2caf-40c7-a875-d74182e98469.txt', isFile: true }, { name: 'deleted', isFile: false }]],
    ['/plugins/Towny/data/residents', [{ name: '446f156d-cbe7-3996-811a-62b0a2b00741.txt', isFile: true }, { name: '3a355d98-1709-350f-92ff-91c5056646ee.txt', isFile: true }, { name: 'deleted', isFile: false }]],
    ['/plugins/Towny/data/townblocks', [{ name: 'world', isFile: false }]],
    ['/plugins/Towny/data/townblocks/world', [{ name: '491_-584_16.data', isFile: true }, { name: '491_-585_16.data', isFile: true }, { name: '491_-586_16.data', isFile: true }]],
    ['/plugins/Essentials/userdata', [{ name: '05f5eb10-17f8-20d0-9fbf-cf345a71eba3.yml', isFile: true }]],
  ])
  return {
    kind: 'sftp',
    async listDir(dir) {
      const rows = dirIndex.get(dir)
      if (rows === undefined) throw new Error(`no fixture dir ${dir}`)
      return rows
    },
    async readFile(path) {
      const text = files.get(path)
      if (text === undefined) throw new Error(`no fixture file ${path}`)
      return text
    },
    async close() {},
  }
}

function testParseKeyValue(): void {
  const kv = parseKeyValue('name=Test1\n\n[section]\nregistered=1797622079510\nnoeq-line\n')
  assert.deepEqual(kv, { name: 'Test1', registered: '1797622079510' })
}

function testParseTown(): void {
  const town = parseTownFile('uuid-x', TOWN_TEST1)
  assert.ok(town !== null)
  assert.equal(town.name, 'Test1')
  assert.equal(town.mayorName, 'Ne1Rae')
  assert.equal(town.registered, 1797622079510)
  assert.equal(town.purchasedBlocks, 1000)
  assert.equal(town.bonusBlocks, 16)
  assert.equal(town.open, false)
  assert.equal(town.isPublic, true)
  assert.equal(town.homeBlock, 'world,499,-594')
}

function testParseResident(): void {
  const mayor = parseResidentFile('uuid-m', RESIDENT_MAYOR)
  assert.ok(mayor !== null)
  assert.deepEqual(mayor.ranks, ['mayor', 'founder'])
  assert.equal(mayor.town, '05f5eb10-17f8-4bd0-9fbf-cf345a71eba3')
  const plain = parseResidentFile('uuid-p', RESIDENT_PLAIN)
  assert.ok(plain !== null)
  assert.equal(plain.town, null)
  assert.deepEqual(plain.ranks, [])
}

function testParseTownblockAndEssentials(): void {
  assert.equal(parseTownblockOwner(TOWNBLOCK_OWNED), '05f5eb10-17f8-4bd0-9fbf-cf345a71eba3')
  assert.equal(parseTownblockOwner(TOWNBLOCK_WILDERNESS), null)
  const bank = parseEssentialsFile(ESSENTIALS_BANK)
  assert.equal(bank.isNpc, true)
  assert.equal(bank.accountName, 'town-Test1')
  assert.equal(bank.money, 75715.0)
}

function testCollectTowns(): Promise<void> {
  return (async () => {
    const payload = await collectTowns(fixtureSource())
    assert.equal(payload.totalClaimed, 2) // only blocks owned by a town count
    assert.equal(payload.towns.length, 2)
    const test1 = payload.towns.find((t) => t.name === 'Test1')
    assert.ok(test1 !== undefined)
    assert.equal(test1.claimsUsed, 2)
    assert.equal(test1.bank, 75715.0) // bank found via NPC candidate heuristic
    assert.deepEqual(
      test1.residents.map((r) => r.name),
      ['Ne1Rae'], // TonyRound has no town and must not attach to any
    )
    assert.deepEqual(test1.residents[0]?.ranks, ['mayor', 'founder'])
    const test2 = payload.towns.find((t) => t.name === 'Test_2')
    assert.ok(test2 !== undefined)
    assert.equal(test2.claimsUsed, 0)
    assert.equal(test2.bank, null)
    assert.equal(test2.isPublic, false)
    // Test_2 has no residents: sorts after Test1
    assert.equal(payload.towns[0]?.name, 'Test1')
  })()
}

const tests = [
  testParseKeyValue,
  testParseTown,
  testParseResident,
  testParseTownblockAndEssentials,
  testCollectTowns,
]

for (const test of tests) {
  await test()
  console.log(`ok ${test.name}`)
}
console.log('all tests passed')
