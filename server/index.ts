import { DurableObject } from 'cloudflare:workers'
import { act, emptyRoom, join, statsBetween, viewFor, type ClientMessage, type RoomData, type ServerMessage, type Stat } from '../src/shared/room'
import type { BackgammonPlayer } from '../src/shared/engine'

interface Env {
  ROOMS: DurableObjectNamespace<Room>
  STATS: DurableObjectNamespace<Stats>
  ASSETS: Fetcher
  ADMIN_KEY?: string
}

type Day = Record<Stat, number>

/** One instance holds the daily counters (Istanbul days). No player data is kept. */
export class Stats extends DurableObject<Env> {
  async add(stats: Stat[]) {
    const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(new Date())
    const day = (await this.ctx.storage.get<Day>(`day:${date}`)) ?? { tables: 0, started: 0, finished: 0 }
    for (const stat of stats) day[stat] += 1
    await this.ctx.storage.put(`day:${date}`, day)
  }

  async recent(): Promise<(Day & { date: string })[]> {
    const rows = await this.ctx.storage.list<Day>({ prefix: 'day:', reverse: true, limit: 30 })
    return [...rows].map(([key, day]) => ({ date: key.slice(4), ...day }))
  }
}

const statsOf = (env: Env) => env.STATS.get(env.STATS.idFromName('toplam'))

async function sameSecret(given: string, expected: string): Promise<boolean> {
  const digest = async (text: string) =>
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))
  const [a, b] = await Promise.all([digest(given), digest(expected)])
  // Compare every byte so the answer time does not reveal how much matched.
  return a.reduce((difference, byte, index) => difference | (byte ^ b[index]), 0) === 0
}

const IDLE_MS = 24 * 60 * 60 * 1000

function secureRandom(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32
}

export class Room extends DurableObject<Env> {
  async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('WebSocket gerekli', { status: 426 })
    if (this.ctx.getWebSockets().length >= 6) return new Response('Oda dolu', { status: 429 })
    const [client, server] = Object.values(new WebSocketPair())
    this.ctx.acceptWebSocket(server)
    return new Response(null, { status: 101, webSocket: client })
  }

  private send(socket: WebSocket, message: ServerMessage) {
    try { socket.send(JSON.stringify(message)) } catch { /* socket already closed */ }
  }

  private seatOf(socket: WebSocket): BackgammonPlayer | null {
    return (socket.deserializeAttachment() as { seat: BackgammonPlayer } | null)?.seat ?? null
  }

  private broadcast(room: RoomData, closing?: WebSocket) {
    const sockets = this.ctx.getWebSockets().filter((s) => s !== closing)
    const online = {
      white: sockets.some((s) => this.seatOf(s) === 'white'),
      black: sockets.some((s) => this.seatOf(s) === 'black'),
    }
    for (const socket of sockets) {
      const seat = this.seatOf(socket)
      if (seat) this.send(socket, { type: 'state', room: viewFor(room, seat, online) })
    }
  }

  async webSocketMessage(socket: WebSocket, raw: string | ArrayBuffer) {
    if (typeof raw !== 'string' || raw.length > 1000) return socket.close(1009, 'mesaj çok büyük')
    try {
      const message = JSON.parse(raw) as ClientMessage
      const stored = await this.ctx.storage.get<RoomData>('room')
      let room: RoomData
      if (message.type === 'join') {
        if (typeof message.token !== 'string' || message.token.length < 16 || typeof message.name !== 'string') {
          throw new Error('Geçersiz istek.')
        }
        if (!stored && !message.create) {
          return this.send(socket, { type: 'error', message: 'Böyle bir masa yok.', fatal: true })
        }
        try {
          const joined = join(stored ?? emptyRoom(), message.token, message.name, secureRandom)
          room = joined.room
          socket.serializeAttachment({ seat: joined.seat })
        } catch (error) {
          return this.send(socket, { type: 'error', message: (error as Error).message, fatal: true })
        }
      } else {
        const seat = this.seatOf(socket)
        if (!seat || !stored) throw new Error('Önce masaya katılmalısın.')
        room = act(stored, seat, message, secureRandom)
      }
      await this.ctx.storage.put('room', room)
      await this.ctx.storage.setAlarm(Date.now() + IDLE_MS)
      this.broadcast(room)
      const stats = statsBetween(stored, room)
      // Counting must never interrupt a game.
      if (stats.length) await statsOf(this.env).add(stats).catch((error) => console.error('stats', error))
    } catch (error) {
      this.send(socket, { type: 'error', message: error instanceof Error ? error.message : 'Hata' })
    }
  }

  async webSocketClose(socket: WebSocket) {
    const room = await this.ctx.storage.get<RoomData>('room')
    if (room) this.broadcast(room, socket)
    try { socket.close() } catch { /* already closed */ }
  }

  async alarm() {
    if (this.ctx.getWebSockets().length > 0) return this.ctx.storage.setAlarm(Date.now() + IDLE_MS)
    await this.ctx.storage.deleteAll()
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (new URL(request.url).pathname === '/api/stats') {
      if (!env.ADMIN_KEY || env.ADMIN_KEY.length < 8) return new Response('ADMIN_KEY ayarlanmamış', { status: 503 })
      const given = request.headers.get('Authorization')?.replace(/^Bearer /, '') ?? ''
      if (!(await sameSecret(given, env.ADMIN_KEY))) return new Response('Yetkisiz', { status: 401 })
      return Response.json(await statsOf(env).recent(), { headers: { 'Cache-Control': 'no-store' } })
    }
    const match = new URL(request.url).pathname.match(/^\/ws\/([A-Z2-9]{6})$/)
    if (match) return env.ROOMS.get(env.ROOMS.idFromName(match[1])).fetch(request)
    return env.ASSETS.fetch(request)
  },
}
