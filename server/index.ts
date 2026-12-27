import { DurableObject } from 'cloudflare:workers'
import {
  act, emptyRoom, join, normalizeRoom, outcomeKind, resultBetween, statsBetween, timeoutAct, viewFor,
  type ClientMessage, type RoomData, type ServerMessage, type Stat,
} from '../src/shared/room'
import type { BackgammonPlayer } from '../src/shared/engine'
import { okeyFetch, type OkeyEnv } from './okey'
import { accountFetch, type AccountEnv } from './accounts'
import { allSalonTables, liveTables, reportTable, salonFetch } from './salons'
import { salonOfTable } from '../src/site/salons'
import { siteFetch, type SiteEnv } from './site'
import { platformFetch, type PlatformEnv } from './platform/routes'
import { gamesFetch, type GamesEnv } from './games'
import { puzzlesFetch } from './puzzles'
import { platformBackup } from './platform/players'
import { closeReport, reportsFor } from './platform/social'
import { MAX_GAP_MS, type PlayState } from '../src/site/playtime'
import { tavlaMatch } from './platform/tavla'
import { countPresence } from './platform/presence'
import { GAMES } from '../src/games/registry'
import { logError, monitorPublicFetch, monitorSnapshot, tableRows } from './monitor'
import type { PlayInfo } from '../src/okey/shared/protocol'
import {
  applyGame, blankProfile, isPublicId, leaderboardRows, mergeLeaderboard, publicIdOf, publicProfile,
  type GameMeta, type GameResult, type MatchMode, type PlayerProfile,
} from '../src/shared/profile'

export { OkeyProfiles, OkeyTable } from './okey'
export { SiteStore } from './site'
export { SalonDirectory } from './salons'
export { AccountStore } from './accounts'
export { Presence } from './platform/presence'
export { GameTable, GameDirectory } from './games'

interface Env extends OkeyEnv, SiteEnv, AccountEnv, PlatformEnv, GamesEnv {
  /** İstek hız sınırı (Cloudflare Rate Limiting). Yerel testte yoksa sınır uygulanmaz. */
  API_LIMIT?: RateLimit
  WS_LIMIT?: RateLimit
  ROOMS: DurableObjectNamespace<Room>
  STATS: DurableObjectNamespace<Stats>
  PROFILES: DurableObjectNamespace<Profiles>
  LOBBY: DurableObjectNamespace<Lobby>
  ASSETS: Fetcher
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

/**
 * Anonymous profiles: the browser's random token is the key. No name, e-mail or sign-up is needed.
 * Her oyuncu kendi anahtarında (`p:<anahtar>`) tutulur. Eski sürümün tek parça `profiles` kaydı
 * silinmez ve değiştirilmez; yalnızca okunur, oyuncu bir el daha oynayınca kaydı yeni anahtara taşınır.
 */
export class Profiles extends DurableObject<Env> {
  private legacyCache: Record<string, PlayerProfile> | null = null

  private async legacy(): Promise<Record<string, PlayerProfile>> {
    this.legacyCache ??= (await this.ctx.storage.get<Record<string, PlayerProfile>>('profiles')) ?? {}
    return this.legacyCache
  }

  private async load(token: string): Promise<PlayerProfile | null> {
    return (await this.ctx.storage.get<PlayerProfile>(`p:${token}`)) ?? (await this.legacy())[token] ?? null
  }

  /** Liderlik önbelleği; yoksa eski kayıt ve yeni anahtarlardan bir kez kurulur. */
  private async board(): Promise<PlayerProfile[]> {
    const cached = await this.ctx.storage.get<PlayerProfile[]>('top')
    if (cached) return cached
    const fresh = new Map(Object.entries(await this.legacy()))
    for (const [key, p] of await this.ctx.storage.list<PlayerProfile>({ prefix: 'p:' })) fresh.set(key.slice(2), p)
    const rows = leaderboardRows([...fresh.values()], 50)
    await this.ctx.storage.put('top', rows)
    return rows
  }

  async record(result: GameResult, meta?: GameMeta): Promise<void> {
    const { winner, loser } = result
    if (winner.token === loser.token || winner.token.length < 16 || loser.token.length < 16) return
    const before = async (token: string, name: string): Promise<PlayerProfile> => {
      const saved = await this.load(token)
      const base = saved ? { ...saved, name: name || saved.name } : blankProfile(token, name || 'Oyuncu')
      return base.id ? base : { ...base, id: await publicIdOf(token) }
    }
    const [w, l] = applyGame(await before(winner.token, winner.name), await before(loser.token, loser.name), Math.max(0, result.points), meta)
    const top = mergeLeaderboard(await this.board(), [w, l])
    await this.ctx.storage.put({
      [`p:${w.token}`]: w, [`p:${l.token}`]: l,
      [`i:${w.id}`]: w.token, [`i:${l.id}`]: l.token,
      top,
    })
  }

  async top(): Promise<PlayerProfile[]> {
    return (await this.board()).slice(0, 20)
  }

  /** Yönetici yedeği: bütün tavla profilleri (eski tek parça kayıt + oyuncu başına anahtarlar). */
  async exportAll(): Promise<Record<string, PlayerProfile>> {
    const all: Record<string, PlayerProfile> = { ...(await this.legacy()) }
    for (const [key, p] of await this.ctx.storage.list<PlayerProfile>({ prefix: 'p:' })) all[key.slice(2)] = p
    return all
  }

  async getProfile(token: string): Promise<PlayerProfile | null> {
    if (token.length < 16 || token.length > 80) return null
    const profile = await this.load(token)
    if (!profile || profile.id) return profile
    return { ...profile, id: await publicIdOf(token) }
  }

  /** Arkadaş listesi için herkese açık profil (anahtar ve maç listesi olmadan). */
  async byPublicId(id: string) {
    if (!isPublicId(id)) return null
    const token = await this.ctx.storage.get<string>(`i:${id}`)
    const profile = token ? await this.load(token) : null
    return profile ? publicProfile(profile) : null
  }

  /** KVKK: oyuncunun Tavla profili, herkese açık kimliği ve sıralama satırı silinir (eski tek parça kayıttaki satırı da). */
  async forget(token: string): Promise<void> {
    if (token.length < 16 || token.length > 80) return
    const profile = await this.load(token)
    const id = profile?.id ?? await publicIdOf(token)
    const legacy = await this.legacy()
    if (legacy[token]) { delete legacy[token]; await this.ctx.storage.put('profiles', legacy) }
    await this.ctx.storage.delete([`p:${token}`, `i:${id}`])
    await this.ctx.storage.put('top', (await this.board()).filter((p) => p.token !== token))
  }

  /** Sunucu içi: herkese açık kimliğin anahtarı (tarayıcıya hiç verilmez). Arkadaşı ortak hesaba taşımak için. */
  async tokenOfPublicId(id: string): Promise<string | null> {
    if (!isPublicId(id)) return null
    return (await this.ctx.storage.get<string>(`i:${id}`)) ?? null
  }
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

function newRoomCode(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('')
}

interface LobbyAttachment { name: string; token: string; room?: string }

/** Single queue for random opponents. Two waiting players get a fresh room code. */
export class Lobby extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    // Tarayıcının canlılık sinyali Durable Object'i uyandırmadan yanıtlanır.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'))
  }

  /** Şu an rastgele rakip bekleyen oyuncu sayısı. */
  async waitingCount(): Promise<number> {
    return this.waiting().length
  }

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('WebSocket gerekli', { status: 426 })
    const url = new URL(request.url)
    const name = (url.searchParams.get('name') ?? '').trim().slice(0, 20) || 'Oyuncu'
    const token = url.searchParams.get('token') ?? ''
    if (token.length < 16 || token.length > 80) return new Response('Geçersiz istek', { status: 400 })
    // Aynı oyuncu ikinci sekmeden kuyruğa girerse eski bekleyişi kapanır; kendisiyle eşleşmez.
    for (const old of this.waiting()) {
      if ((old.deserializeAttachment() as LobbyAttachment).token !== token) continue
      this.send(old, { type: 'error', message: 'Başka bir pencerede rakip aranıyor.' })
      try { old.close(4001, 'replaced') } catch { /* already closed */ }
    }
    const [client, server] = Object.values(new WebSocketPair())
    this.ctx.acceptWebSocket(server)
    server.serializeAttachment({ name, token } satisfies LobbyAttachment)
    this.pair()
    return new Response(null, { status: 101, webSocket: client })
  }

  private send(socket: WebSocket, message: { type: 'waiting' } | { type: 'paired'; code: string } | { type: 'error'; message: string }) {
    try { socket.send(JSON.stringify(message)) } catch { /* socket already closed */ }
  }

  private waiting(): WebSocket[] {
    // Kapanmakta olan bağlantılar kuyrukta sayılmaz; yoksa canlı oyuncular onlarla eşleşmeye çalışıp takılır.
    return this.ctx.getWebSockets().filter((s) => s.readyState === 1 && !(s.deserializeAttachment() as LobbyAttachment | null)?.room)
  }

  private async pair(): Promise<void> {
    for (;;) {
      const queue = this.waiting()
      if (queue.length < 2) return
      const [first, second] = queue
      const a = first.deserializeAttachment() as LobbyAttachment
      const b = second.deserializeAttachment() as LobbyAttachment
      const code = newRoomCode()
      // Mark both before awaiting, so a second pairing pass cannot pick them again.
      first.serializeAttachment({ ...a, room: code } satisfies LobbyAttachment)
      second.serializeAttachment({ ...b, room: code } satisfies LobbyAttachment)
      try {
        await this.env.ROOMS.get(this.env.ROOMS.idFromName(code)).ensure()
      } catch (error) {
        console.error('lobby ensure', error)
        this.send(first, { type: 'error', message: 'Masa açılamadı, tekrar dene.' })
        this.send(second, { type: 'error', message: 'Masa açılamadı, tekrar dene.' })
        try { first.close() } catch { /* already closed */ }
        try { second.close() } catch { /* already closed */ }
        continue
      }
      if (first.readyState !== 1 || second.readyState !== 1) {
        // One player left while the room was being opened. Put the other back in the queue.
        const alive = first.readyState === 1 ? first : second.readyState === 1 ? second : null
        if (alive) {
          const info = alive.deserializeAttachment() as LobbyAttachment
          alive.serializeAttachment({ name: info.name, token: info.token } satisfies LobbyAttachment)
          this.send(alive, { type: 'waiting' })
        }
        try { first.close() } catch { /* already closed */ }
        try { second.close() } catch { /* already closed */ }
        continue
      }
      this.send(first, { type: 'paired', code })
      this.send(second, { type: 'paired', code })
    }
  }

  async webSocketMessage() { /* The client only listens. */ }

  async webSocketClose(socket: WebSocket) {
    try { socket.close() } catch { /* already closed */ }
  }

  async webSocketError(socket: WebSocket) {
    try { socket.close() } catch { /* already closed */ }
  }
}

const statsOf = (env: Env) => env.STATS.get(env.STATS.idFromName('toplam'))
const profilesOf = (env: Env) => env.PROFILES.get(env.PROFILES.idFromName('oyuncular'))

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
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    // Tarayıcı birkaç saniyede bir "ping" yollar; yanıt nesneyi uyandırmadan verilir.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'))
  }

  /** Creates an empty table. Used by the random match queue before it sends the code. */
  async ensure(): Promise<void> {
    if (await this.ctx.storage.get('room')) return
    await this.ctx.storage.put('mode', 'quick' satisfies MatchMode)
    await this.ctx.storage.put('room', emptyRoom())
    await this.ctx.storage.put('idleAt', Date.now() + IDLE_MS)
    await this.ctx.storage.setAlarm(Date.now() + IDLE_MS)
  }

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('WebSocket gerekli', { status: 426 })
    if (this.ctx.getWebSockets().length >= 6) return new Response('Oda dolu', { status: 429 })
    const code = new URL(request.url).pathname.split('/')[2] ?? ''
    if (/^[A-Z2-9]{6}$/.test(code)) await this.ctx.storage.put('code', code)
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

  // Oynama süresi ödülü: çipler okey çip hesabına yazılır (tarayıcının okey anahtarı join ile gelir).
  private lastActive = new Map<BackgammonPlayer, number>()
  private plays = new Map<BackgammonPlayer, PlayInfo>()

  private chipTokenOf(socket: WebSocket): string | null {
    return (socket.deserializeAttachment() as { chips?: string } | null)?.chips ?? null
  }

  private async creditPlay(socket: WebSocket, seat: BackgammonPlayer, ms: number) {
    const token = this.chipTokenOf(socket)
    if (!token) return
    try {
      const stub = this.env.OKEY_PROFILES.get(this.env.OKEY_PROFILES.idFromName('all'))
      const response = await stub.fetch('https://profiles/internal/play', { method: 'POST', body: JSON.stringify({ token, ms }) })
      if (!response.ok) return
      const p = await response.json<{ chips: number; play?: PlayState; award: number }>()
      const before = this.plays.get(seat)
      this.plays.set(seat, {
        ms: p.play?.ms ?? 0, tier: p.play?.tier ?? 0, chips: p.chips,
        award: p.award || (before?.award ?? 0), awardAt: p.award ? Date.now() : (before?.awardAt ?? 0),
      })
    } catch { /* ödül sayacı oyunu durdurmaz */ }
  }

  private async activity(socket: WebSocket, seat: BackgammonPlayer) {
    const now = Date.now()
    const gap = Math.min(now - (this.lastActive.get(seat) ?? now), MAX_GAP_MS)
    this.lastActive.set(seat, now)
    if (gap >= 1000) await this.creditPlay(socket, seat, gap)
  }

  private broadcast(room: RoomData, closing?: WebSocket) {
    const sockets = this.ctx.getWebSockets().filter((s) => s !== closing)
    const online = {
      white: sockets.some((s) => this.seatOf(s) === 'white'),
      black: sockets.some((s) => this.seatOf(s) === 'black'),
    }
    for (const socket of sockets) {
      const seat = this.seatOf(socket)
      if (seat) this.send(socket, { type: 'state', room: viewFor(room, seat, online), play: this.plays.get(seat) ?? null })
    }
    this.ctx.waitUntil(this.report(room, online))
  }

  private lastReport = ''
  /** Salon listesindeki doluluk; yalnızca değişince bildirilir. */
  private async report(room: RoomData, online: Record<BackgammonPlayer, boolean>) {
    const code = await this.ctx.storage.get<string>('code')
    if (!code) return
    const players = (['white', 'black'] as const).flatMap((s) => (room.seats[s] && online[s] ? [room.seats[s]!.name] : []))
    const playing = Boolean(room.game && !room.game.winner)
    const signature = JSON.stringify([players, playing])
    if (signature === this.lastReport) return
    this.lastReport = signature
    await reportTable(this.env, { game: 'tavla', code, players, playing })
  }

  /** Keeps the room alive, and rings at the turn deadline when a game is running. */
  private async schedule(room: RoomData) {
    const idleAt = Date.now() + IDLE_MS
    await this.ctx.storage.put('idleAt', idleAt)
    const active = room.game && !room.game.winner && room.deadline ? room.deadline : null
    await this.ctx.storage.setAlarm(active ? Math.min(active, idleAt) : idleAt)
  }

  private async count(before: RoomData | undefined, after: RoomData) {
    const stats = statsBetween(before, after)
    // Counting must never interrupt a game.
    if (stats.length) await statsOf(this.env).add(stats).catch((error) => console.error('stats', error))
    const result = resultBetween(before, after)
    if (result) {
      const meta: GameMeta = { kind: outcomeKind(after) ?? 'single', mode: await this.mode(), at: Date.now() }
      await profilesOf(this.env).record(result, meta).catch((error) => console.error('profiles', error))
      // Ortak maç geçmişi ve oyun istatistiği (platform); hata oyunu bozmaz.
      if (this.env.DB) {
        const code = (await this.ctx.storage.get<string>('code')) ?? ''
        await tavlaMatch(this.env.DB, code, result, meta).catch((error) => console.error('platform tavla', error))
      }
    }
    if (result && after.game?.winner) await this.rewardResult(after.game.winner, after)
  }

  /** Masa salondan mı, rastgele eşleşmeden mi, arkadaş davetinden mi açıldı. */
  private async mode(): Promise<MatchMode> {
    const saved = await this.ctx.storage.get<MatchMode>('mode')
    if (saved) return saved
    const code = (await this.ctx.storage.get<string>('code')) ?? ''
    return salonOfTable('tavla', code) ? 'salon' : 'friend'
  }

  /** Tavla eli bitince iki oyuncunun çip hesabına (görev, seviye, haftalık sıralama) işlenir. */
  private async rewardResult(winner: BackgammonPlayer, room: RoomData) {
    const stub = this.env.OKEY_PROFILES.get(this.env.OKEY_PROFILES.idFromName('all'))
    const done = new Set<string>()
    for (const socket of this.ctx.getWebSockets()) {
      const seat = this.seatOf(socket)
      const token = this.chipTokenOf(socket)
      if (!seat || !token || done.has(token)) continue
      done.add(token)
      await stub.fetch('https://profiles/internal/result', { method: 'POST', body: JSON.stringify({ token, win: seat === winner, name: room.seats[seat]?.name }) })
        .catch((error) => console.error('result', error))
    }
  }

  async webSocketMessage(socket: WebSocket, raw: string | ArrayBuffer) {
    if (typeof raw !== 'string' || raw.length > 1000) return socket.close(1009, 'mesaj çok büyük')
    // Otomatik yanıt kurulamadığı ortamlarda (yerel test) canlılık sinyali burada yanıtlanır.
    if (raw === 'ping') { try { socket.send('pong') } catch { /* kapandı */ } return }
    try {
      const message = JSON.parse(raw) as ClientMessage
      const saved = await this.ctx.storage.get<RoomData>('room')
      const stored = saved ? normalizeRoom(saved) : undefined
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
          const seatInfo = room.seats[joined.seat]!
          if (!seatInfo.id) room = { ...room, seats: { ...room.seats, [joined.seat]: { ...seatInfo, id: await publicIdOf(message.token) } } }
          // Aynı oyuncu ikinci kez bağlandıysa (ikinci sekme ya da kopup gelen telefon) eski bağlantı kapanır.
          for (const other of this.ctx.getWebSockets()) {
            if (other === socket || this.seatOf(other) !== joined.seat) continue
            this.send(other, { type: 'error', message: 'Bu masa başka bir pencerede açıldı.', fatal: true, reason: 'replaced' })
            try { other.close(4001, 'replaced') } catch { /* already closed */ }
          }
          const chips = typeof message.chips === 'string' && /^[a-z0-9-]{16,64}$/i.test(message.chips) ? message.chips : undefined
          socket.serializeAttachment({ seat: joined.seat, chips })
          this.lastActive.set(joined.seat, Date.now())
          await this.creditPlay(socket, joined.seat, 0)
        } catch (error) {
          return this.send(socket, { type: 'error', message: (error as Error).message, fatal: true })
        }
      } else {
        const seat = this.seatOf(socket)
        if (!seat || !stored) throw new Error('Önce masaya katılmalısın.')
        room = act(stored, seat, message, secureRandom)
        if (message.type !== 'say') await this.activity(socket, seat)
      }
      await this.ctx.storage.put('room', room)
      await this.schedule(room)
      this.broadcast(room)
      await this.count(stored, room)
    } catch (error) {
      this.send(socket, { type: 'error', message: error instanceof Error ? error.message : 'Hata' })
    }
  }

  async webSocketClose(socket: WebSocket) {
    const saved = await this.ctx.storage.get<RoomData>('room')
    if (saved) this.broadcast(normalizeRoom(saved), socket)
    try { socket.close() } catch { /* already closed */ }
  }

  async alarm() {
    const saved = await this.ctx.storage.get<RoomData>('room')
    if (!saved) return
    const room = normalizeRoom(saved)
    const sockets = this.ctx.getWebSockets()
    const idleAt = (await this.ctx.storage.get<number>('idleAt')) ?? 0
    if (sockets.length === 0) {
      if (Date.now() >= idleAt) { await this.ctx.storage.deleteAll(); return }
      await this.ctx.storage.setAlarm(idleAt)
      return
    }
    if (room.game && !room.game.winner && room.deadline && room.deadline <= Date.now()) {
      let next: RoomData
      try {
        next = timeoutAct(room, secureRandom)
      } catch (error) {
        console.error('timeout', error)
        await logError(this.env, 'tavla süre aşımı', error)
        next = { ...room, deadline: null }
      }
      await this.ctx.storage.put('room', next)
      await this.schedule(next)
      this.broadcast(next)
      await this.count(room, next)
      return
    }
    await this.schedule(room)
  }
}

/**
 * IP başına istek sınırı. Türkiye'de mobil operatörlerde birçok kullanıcı aynı IP'yi paylaştığı için sınırlar geniş tutuldu:
 * dakikada 600 API isteği, 120 yeni masa bağlantısı.
 */
async function rateLimited(request: Request, url: URL, env: Env): Promise<Response | null> {
  const ip = request.headers.get('CF-Connecting-IP') ?? ''
  if (!ip) return null
  const ws = url.pathname.startsWith('/ws/')
  const limiter = ws ? env.WS_LIMIT : url.pathname.startsWith('/api/') || url.pathname.startsWith('/auth/') ? env.API_LIMIT : undefined
  if (!limiter) return null
  try {
    const { success } = await limiter.limit({ key: `${ws ? 'ws' : 'api'}:${ip}` })
    if (success) return null
  } catch { return null }
  return new Response('Çok fazla istek. Biraz bekleyip tekrar dene.', { status: 429, headers: { 'Retry-After': '60' } })
}

async function adminOk(request: Request, env: Env): Promise<Response | null> {
  if (!env.ADMIN_KEY || env.ADMIN_KEY.length < 8) return new Response('ADMIN_KEY ayarlanmamış', { status: 503 })
  const given = request.headers.get('Authorization')?.replace(/^Bearer /, '') ?? ''
  return (await sameSecret(given, env.ADMIN_KEY)) ? null : new Response('Yetkisiz', { status: 401 })
}

/** Yönetim paneli şikâyet kuyruğu: açık/kapalı şikâyetleri listeler, kapatır. */
async function complaints(request: Request, url: URL, env: Env): Promise<Response> {
  const denied = await adminOk(request, env)
  if (denied) return denied
  if (!env.DB) return Response.json({ error: 'Veritabanı bağlı değil' }, { status: 503 })
  if (request.method === 'GET') return Response.json(await reportsFor(env.DB, url.searchParams.get('durum') === 'kapali' ? 'kapali' : 'acik'), { headers: { 'Cache-Control': 'no-store' } })
  const close = url.pathname.match(/^\/api\/admin\/sikayetler\/(r_[0-9a-f]{20})\/kapat$/)
  if (close && request.method === 'POST') { await closeReport(env.DB, close[1]); return Response.json({ ok: true }) }
  return Response.json({ error: 'Bilinmeyen istek' }, { status: 404 })
}

/** Yönetim panelinin canlı izleme ekranı: çevrimiçi, masalar, hatalar, şikâyetler, trafik kaynakları. */
async function monitor(request: Request, env: Env): Promise<Response> {
  const denied = await adminOk(request, env)
  if (denied) return denied
  const data = await monitorSnapshot({
    online: () => countPresence(env),
    tables: async () => {
      const [salon, games] = await Promise.all([
        allSalonTables(env),
        env.GAME_DIRECTORY.get(env.GAME_DIRECTORY.idFromName('masalar')).all().catch(() => []),
      ])
      return tableRows(salon, games, {
        salonOf: (game, code) => (game === 'okey' || game === '101' || game === 'tavla' ? salonOfTable(game, code)?.name ?? null : null),
        gameName: (game) => GAMES[game]?.info.name ?? game,
      })
    },
    waiting: () => env.LOBBY.get(env.LOBBY.idFromName('lobi')).waitingCount(),
    db: env.DB,
  })
  return Response.json(data, { headers: { 'Cache-Control': 'no-store' } })
}

/** Yönetici yedeği: çip defteri, haftalık sıralama, tavla profilleri ve hesaplar tek JSON dosyası olarak iner. */
async function backup(request: Request, env: Env): Promise<Response> {
  if (!env.ADMIN_KEY || env.ADMIN_KEY.length < 8) return new Response('ADMIN_KEY ayarlanmamış', { status: 503 })
  const given = request.headers.get('Authorization')?.replace(/^Bearer /, '') ?? ''
  if (!(await sameSecret(given, env.ADMIN_KEY))) return new Response('Yetkisiz', { status: 401 })
  const okey = await env.OKEY_PROFILES.get(env.OKEY_PROFILES.idFromName('all')).fetch('https://profiles/internal/export')
  const body = {
    at: new Date().toISOString(),
    okey: await okey.json(),
    tavla: await profilesOf(env).exportAll(),
    accounts: await env.ACCOUNTS.get(env.ACCOUNTS.idFromName('hesaplar')).exportAll(),
    platform: env.DB ? await platformBackup(env.DB) : null,
  }
  const day = body.at.slice(0, 10)
  return new Response(JSON.stringify(body), {
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Content-Disposition': `attachment; filename="ultra-oyun-yedek-${day}.json"` },
  })
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    try {
      return await handle(request, env)
    } catch (error) {
      // Beklenmeyen sunucu hatası yönetim panelindeki hata listesine yazılır; yanıt eskisi gibi 500 olur.
      console.error('istek', error)
      await logError(env, `sunucu ${pathGroup(new URL(request.url).pathname)}`, error)
      return new Response('Sunucu hatası', { status: 500 })
    }
  },
}

/** Hata kaydında yolun yalnızca ilk iki parçası tutulur (masa kodu, oyuncu kimliği gibi ayrıntılar düşer). */
export function pathGroup(pathname: string): string {
  return '/' + pathname.split('/').filter(Boolean).slice(0, 2).map((part) => (/[0-9]/.test(part) && part.length > 4 ? '…' : part)).join('/')
}

async function handle(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url)
  // Eski alt alan adından gelenler tek siteye yönlendirilir.
  if (url.hostname === 'okey.ultraentegre.site') return Response.redirect(`https://ultraentegre.site/okey/${url.search}`, 301)
  // Giriş çerezleri ve Google/Facebook dönüş adresi tek alan adında olsun.
  if (url.hostname === 'www.ultraentegre.site') return Response.redirect(`https://ultraentegre.site${url.pathname}${url.search}`, 301)
  const limited = await rateLimited(request, url, env)
  if (limited) return limited
  if (url.pathname === '/api/admin/yedek' && request.method === 'GET') return backup(request, env)
  if (url.pathname.startsWith('/api/admin/sikayetler')) return complaints(request, url, env)
  if (url.pathname === '/api/admin/canli' && request.method === 'GET') return monitor(request, env)
  const own = (await monitorPublicFetch(request, env)) ?? (await platformFetch(request, env)) ?? (await gamesFetch(request, env)) ?? (await puzzlesFetch(request, env)) ?? (await okeyFetch(request, env)) ?? (await siteFetch(request, env)) ?? (await accountFetch(request, env)) ?? (await salonFetch(request, env))
  if (own) return own
  if (url.pathname === '/api/stats') {
    if (!env.ADMIN_KEY || env.ADMIN_KEY.length < 8) return new Response('ADMIN_KEY ayarlanmamış', { status: 503 })
    const given = request.headers.get('Authorization')?.replace(/^Bearer /, '') ?? ''
    if (!(await sameSecret(given, env.ADMIN_KEY))) return new Response('Yetkisiz', { status: 401 })
    return Response.json(await statsOf(env).recent(), { headers: { 'Cache-Control': 'no-store' } })
  }
  if (url.pathname === '/api/leaderboard') {
    if (request.method !== 'GET') return new Response('Yöntem yok', { status: 405 })
    const rows = await profilesOf(env).top()
    return Response.json(
      rows.map((row) => publicProfile(row)),
      { headers: { 'Cache-Control': 'no-store' } },
    )
  }
  if (url.pathname === '/api/profile') {
    if (request.method !== 'GET') return new Response('Yöntem yok', { status: 405 })
    const profile = await profilesOf(env).getProfile(url.searchParams.get('token') ?? '')
    if (!profile) return Response.json(null, { headers: { 'Cache-Control': 'no-store' } })
    const { token: _token, ...safe } = profile
    return Response.json(safe, { headers: { 'Cache-Control': 'no-store' } })
  }
  if (url.pathname === '/api/tavla/oyuncu') {
    if (request.method !== 'GET') return new Response('Yöntem yok', { status: 405 })
    const found = await profilesOf(env).byPublicId(url.searchParams.get('id') ?? '')
    return Response.json(found, { headers: { 'Cache-Control': 'no-store' } })
  }
  if (url.pathname === '/api/tavla/canli') {
    if (request.method !== 'GET') return new Response('Yöntem yok', { status: 405 })
    const [tables, waiting] = await Promise.all([
      liveTables(env, 'tavla'),
      env.LOBBY.get(env.LOBBY.idFromName('lobi')).waitingCount().catch(() => 0),
    ])
    return Response.json({ ...tables, waiting }, { headers: { 'Cache-Control': 'no-store' } })
  }
  if (url.pathname === '/ws/quick') {
    return env.LOBBY.get(env.LOBBY.idFromName('lobi')).fetch(request)
  }
  const match = url.pathname.match(/^\/ws\/([A-Z2-9]{6})$/)
  if (match) return env.ROOMS.get(env.ROOMS.idFromName(match[1])).fetch(request)
  return env.ASSETS.fetch(request)
}
