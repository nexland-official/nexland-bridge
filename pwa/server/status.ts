import type { Socket } from 'node:net'
import { connect } from 'node:net'
import type { ServerStatus } from './types.js'

/**
 * Minimal Minecraft Java-edition status ping.
 * Handshake (0x00, next state 1) → status request (0x00) → JSON response.
 */

function writeVarInt(value: number): number[] {
  const bytes: number[] = []
  let v = value
  do {
    let byte = v & 0x7f
    v >>>= 7
    if (v !== 0) byte |= 0x80
    bytes.push(byte)
  } while (v !== 0)
  return bytes
}

function writeString(value: string): number[] {
  const payload = Buffer.from(value, 'utf8')
  return [...writeVarInt(payload.length), ...payload]
}

function writeUShort(value: number): number[] {
  return [(value >> 8) & 0xff, value & 0xff]
}

class BufferReader {
  private offset = 0
  constructor(private readonly buffer: Buffer) {}

  readVarInt(): number {
    let result = 0
    let shift = 0
    for (;;) {
      if (this.offset >= this.buffer.length) throw new Error('status ping: truncated varint')
      const byte = this.buffer[this.offset++]!
      result |= (byte & 0x7f) << shift
      if ((byte & 0x80) === 0) return result
      shift += 7
      if (shift > 28) throw new Error('status ping: varint too long')
    }
  }

  readString(): string {
    const length = this.readVarInt()
    const text = this.buffer.subarray(this.offset, this.offset + length).toString('utf8')
    this.offset += length
    return text
  }
}

interface StatusResponse {
  version?: { name?: unknown }
  players?: { online?: unknown; max?: unknown }
  description?: unknown
}

function flattenMotd(description: unknown): string {
  if (typeof description === 'string') return description
  if (description !== null && typeof description === 'object') {
    const withText = description as { text?: unknown; extra?: unknown }
    const parts: string[] = []
    if (typeof withText.text === 'string') parts.push(withText.text)
    if (Array.isArray(withText.extra)) {
      for (const part of withText.extra) parts.push(flattenMotd(part))
    }
    return parts.join('')
  }
  return ''
}

export function pingServer(host: string, port: number, timeoutMs: number): Promise<ServerStatus> {
  return new Promise((resolve, reject) => {
    const started = Date.now()
    const socket: Socket = connect({ host, port })
    const fail = (error: Error): void => {
      socket.destroy()
      reject(error)
    }
    socket.setTimeout(timeoutMs, () => fail(new Error('status ping: timeout')))

    // Handshake: packet id 0x00, protocol 754, host, port, next state 1 (status).
    const packetBody = [
      ...writeVarInt(0),
      ...writeVarInt(754),
      ...writeString(host),
      ...writeUShort(port),
      ...writeVarInt(1),
    ]
    const packet = [...writeVarInt(packetBody.length), ...packetBody]

    socket.on('error', fail)
    socket.on('connect', () => {
      socket.write(Buffer.from(packet))
      socket.write(Buffer.from([...writeVarInt(1), 0])) // status request
    })
    socket.on('data', (chunk: Buffer) => {
      try {
        const reader = new BufferReader(chunk)
        reader.readVarInt() // total packet length
        const id = reader.readVarInt()
        if (id !== 0) throw new Error(`status ping: unexpected packet id ${id}`)
        const json = reader.readString()
        const parsed = JSON.parse(json) as StatusResponse
        const status: ServerStatus = {
          online: true,
          playersOnline: typeof parsed.players?.online === 'number' ? parsed.players.online : 0,
          playersMax: typeof parsed.players?.max === 'number' ? parsed.players.max : 0,
          motd: flattenMotd(parsed.description),
          version: typeof parsed.version?.name === 'string' ? parsed.version.name : null,
          latencyMs: Date.now() - started,
          fetchedAt: Date.now(),
        }
        socket.destroy()
        resolve(status)
      } catch (error) {
        fail(error instanceof Error ? error : new Error(String(error)))
      }
    })
  })
}

export async function readServerStatus(
  host: string,
  port: number,
  timeoutMs: number,
): Promise<ServerStatus> {
  try {
    return await pingServer(host, port, timeoutMs)
  } catch {
    return {
      online: false,
      playersOnline: 0,
      playersMax: 0,
      motd: '',
      version: null,
      latencyMs: 0,
      fetchedAt: Date.now(),
    }
  }
}
