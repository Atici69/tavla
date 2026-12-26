import { DurableObject } from 'cloudflare:workers'
import { act, emptyRoom, join, viewFor, type ClientMessage, type RoomData, type ServerMessage } from '../src/shared/room'
import type { BackgammonPlayer } from '../src/shared/engine'

interface Env { ROOMS: DurableObjectNamespace<Room>; ASSETS: Fetcher }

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
    const match = new URL(request.url).pathname.match(/^\/ws\/([A-Z2-9]{6})$/)
    if (match) return env.ROOMS.get(env.ROOMS.idFromName(match[1])).fetch(request)
    return env.ASSETS.fetch(request)
  },
}
