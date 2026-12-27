import { DurableObject } from 'cloudflare:workers'
import { GAMES, gameIds, isGameId, publicTables } from '../src/games/registry'
import type { GameId, Level } from '../src/games/core/types'
import { cleanChat } from '../src/site/chat'
import { guestFor, recordMatch, redeemTicket } from './platform/players'
import { markJoined, reportTournament, tournamentTable } from './platform/competition'
import { logError } from './monitor'

/** Yeni oyunların ortak masası: sıra, süre, bot, yeniden bağlanma, izleyici, sohbet, maç kaydı. */
export interface GamesEnv { GAME_TABLES: DurableObjectNamespace<GameTable>; GAME_DIRECTORY: DurableObjectNamespace<GameDirectory>; DB?: D1Database }

const TOKEN = /^[a-z0-9-]{16,64}$/i
const TURN_LIMIT = 60_000
const AWAY_LIMIT = 20_000
const BOT_DELAY = 900
const LEVELS: Level[] = ['kolay', 'orta', 'zor']
const BOT_NAMES = ['Bilgisayar 1', 'Bilgisayar 2', 'Bilgisayar 3', 'Bilgisayar 4']
const cleanName = (value: unknown) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, 16) || 'Oyuncu'
const secureRandom = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32

interface Seat { token: string; name: string; pid?: string }
interface ChatLine { seat: number; name: string; text: string; at: number }
interface Saved {
  game: GameId; code: string; players: number; level: Level
  seats: (Seat | null)[]
  /** Oyun başlamadıysa null: masa oyuncu bekliyor. */
  state: unknown | null
  chat: ChatLine[]; deadline: number; openedAt: number; hand: number; recorded: boolean; started: number
  chatAt: Record<number, number>
  /** Turnuva maçı: yalnızca bu iki oyuncu oturur, bilgisayar eklenmez. */
  tournament?: { tid: string; seats: [string, string] }
  /** Elin hamle sayıları (oyun sonu özeti için). */
  moves?: number[]
  endedAt?: number
}

export async function gamesFetch(request: Request, env: GamesEnv): Promise<Response | null> {
  const url = new URL(request.url)
  const table = url.pathname.match(/^\/ws\/oyun\/([a-z]+)\/([A-Z0-9]{6})$/)
  if (table) {
    if (!isGameId(table[1])) return new Response('Bilinmeyen oyun', { status: 404 })
    const stub = env.GAME_TABLES.get(env.GAME_TABLES.idFromName(`${table[1]}:${table[2]}`))
    const ticket = url.searchParams.get('bilet')
    if (ticket && env.DB) {
      const player = await redeemTicket(env.DB, ticket)
      const inner = new URL(request.url)
      inner.searchParams.delete('bilet')
      inner.searchParams.set('token', player?.okey_token ?? '')
      return stub.fetch(new Request(inner, request))
    }
    return stub.fetch(request)
  }
  const list = url.pathname.match(/^\/api\/oyun\/([a-z]+)\/masalar$/)
  if (list && isGameId(list[1])) {
    return Response.json(await env.GAME_DIRECTORY.get(env.GAME_DIRECTORY.idFromName('masalar')).list(list[1]), { headers: { 'Cache-Control': 'no-store' } })
  }
  if (url.pathname === '/api/oyun/liste') {
    return Response.json(gameIds().map((id) => GAMES[id].info), { headers: { 'Cache-Control': 'public, max-age=300' } })
  }
  return null
}

/** Açık masaların doluluğu (oyun merkezi ve hızlı oyna için). */
export class GameDirectory extends DurableObject<GamesEnv> {
  async report(info: { game: GameId; code: string; players: string[]; seats: number; playing: boolean; spectators: number }) {
    const key = `t:${info.game}:${info.code}`
    if (info.players.length === 0 && info.spectators === 0) await this.ctx.storage.delete(key)
    else await this.ctx.storage.put(key, { ...info, at: Date.now() })
  }
  /** Bütün yeni oyunların şu an dolu görünen masaları (yönetim paneli için). */
  async all() {
    const rows = await this.ctx.storage.list<{ game: GameId; code: string; players: string[]; seats: number; playing: boolean; spectators: number; at: number }>({ prefix: 't:' })
    const now = Date.now()
    return [...rows.values()].filter((r) => now - r.at < 15 * 60_000)
  }

  async list(game: GameId) {
    const rows = await this.ctx.storage.list<{ code: string; players: string[]; seats: number; playing: boolean; spectators: number; at: number }>({ prefix: `t:${game}:` })
    const now = Date.now()
    const known = new Map([...rows.values()].filter((r) => now - r.at < 15 * 60_000).map((r) => [r.code, r]))
    const open = publicTables(game).map((code) => known.get(code) ?? { code, players: [], seats: 0, playing: false, spectators: 0, at: 0 })
    // Özel masalardan izlenebilir olanlar (oyunda, en az bir gerçek oyuncu).
    const live = [...known.values()].filter((r) => r.playing && !publicTables(game).includes(r.code)).slice(0, 20)
    return { open, live }
  }
}

export class GameTable extends DurableObject<GamesEnv> {
  private saved: Saved | null = null

  constructor(ctx: DurableObjectState, env: GamesEnv) {
    super(ctx, env)
    ctx.blockConcurrencyWhile(async () => { this.saved = (await ctx.storage.get<Saved>('table')) ?? null })
  }

  private module() { return GAMES[this.saved!.game].module }
  private connected(seat: number) { return this.ctx.getWebSockets(`s${seat}`).some((s) => s.readyState === WebSocket.OPEN) }

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('websocket gerekli', { status: 426 })
    const url = new URL(request.url)
    const [, , , game, code] = url.pathname.split('/')
    if (!isGameId(game) || !/^[A-Z0-9]{6}$/.test(code)) return new Response('geçersiz', { status: 400 })
    const pair = new WebSocketPair()
    const refuse = (message: string) => {
      pair[1].accept(); pair[1].send(JSON.stringify({ t: 'fatal', message })); pair[1].close(1000)
      return new Response(null, { status: 101, webSocket: pair[0] })
    }
    if (this.ctx.getWebSockets().length >= 60) return refuse('Masa çok kalabalık.')
    const token = url.searchParams.get('token') ?? ''
    const spectate = url.searchParams.get('izle') === '1'
    if (!this.saved) {
      if (spectate) return refuse('Bu masada henüz oyun yok.')
      let tournament: Saved['tournament'] = undefined
      if (this.env.DB) { try { tournament = (await tournamentTable(this.env.DB, game, code)) ?? undefined } catch (error) { console.error('turnuva', error) } }
      const info = GAMES[game].module
      const requested = Number(url.searchParams.get('oyuncu'))
      const players = info.players.includes(requested) ? requested : info.players[0]
      const level = (LEVELS as string[]).includes(url.searchParams.get('seviye') ?? '') ? url.searchParams.get('seviye') as Level : 'orta'
      if (!this.saved) {
        this.saved = tournament
          ? { game, code, players: 2, level, seats: [null, null], state: null, chat: [], deadline: 0, openedAt: Date.now(), hand: 0, recorded: false, started: 0, chatAt: {}, tournament }
          : { game, code, players, level, seats: Array(players).fill(null), state: null, chat: [], deadline: 0, openedAt: Date.now(), hand: 0, recorded: false, started: 0, chatAt: {} }
      }
    }
    const saved = this.saved
    let seat = TOKEN.test(token) ? saved.seats.findIndex((s) => s?.token === token) : -1
    if (seat < 0 && !spectate && TOKEN.test(token)) {
      const name = cleanName(url.searchParams.get('name'))
      let pid: string | undefined
      if (this.env.DB) { try { pid = (await guestFor(this.env.DB, token, '', name)).id } catch { /* kimlik olmadan da oynanır */ } }
      // Turnuva masasında her oyuncunun koltuğu bellidir; başkası yalnızca izler.
      seat = saved.tournament ? saved.tournament.seats.indexOf(pid ?? '') : saved.seats.findIndex((s) => s === null)
      if (saved.tournament && seat < 0) return refuse('Bu turnuva maçı başka oyunculara ait. İzleyici olarak girebilirsin.')
      if (seat >= 0 && !saved.seats[seat]) {
        saved.seats[seat] = { token, name, pid }
        if (saved.tournament && pid && this.env.DB) await markJoined(this.env.DB, code, pid).catch((error) => console.error('turnuva', error))
      }
    }
    if (seat < 0 && !spectate && !TOKEN.test(token)) return refuse('Oyuncu bilgisi alınamadı, sayfayı yenile.')
    const tag = seat >= 0 ? `s${seat}` : 'izle'
    if (seat >= 0) for (const old of this.ctx.getWebSockets(tag)) old.close(1000, 'başka sekme')
    this.ctx.acceptWebSocket(pair[1], [tag])
    // Bütün koltuklar dolunca oyun kendiliğinden başlar.
    if (!saved.state && saved.seats.every(Boolean)) this.start()
    await this.commit()
    return new Response(null, { status: 101, webSocket: pair[0] })
  }

  private start() {
    const saved = this.saved!
    saved.state = this.module().create(saved.players, secureRandom)
    saved.hand += 1
    saved.recorded = false
    saved.started = Date.now()
    saved.moves = Array(saved.players).fill(0)
    saved.endedAt = 0
  }

  private count(seat: number) {
    const saved = this.saved!
    saved.moves = saved.moves ?? Array(saved.players).fill(0)
    saved.moves[seat] = (saved.moves[seat] ?? 0) + 1
  }

  async webSocketMessage(socket: WebSocket, raw: string | ArrayBuffer) {
    const saved = this.saved
    if (!saved || typeof raw !== 'string' || raw.length > 2000) return
    const tag = this.ctx.getTags(socket)[0]
    if (!tag?.startsWith('s')) return // izleyici yalnızca izler
    const seat = Number(tag.slice(1))
    try {
      const message = JSON.parse(raw) as { t: string; action?: unknown; text?: string }
      if (message.t === 'chat') {
        const text = cleanChat(message.text)
        const now = Date.now()
        if (!text || now - (saved.chatAt[seat] ?? 0) < 1000) return
        saved.chatAt[seat] = now
        saved.chat = [...saved.chat, { seat, name: saved.seats[seat]?.name ?? 'Oyuncu', text, at: now }].slice(-40)
        await this.commit(false)
      } else if (message.t === 'start') {
        // Boş koltuklar bilgisayarla doldurulup oyun başlatılır.
        if (!saved.state && !saved.tournament) { this.start(); await this.commit() }
      } else if (message.t === 'rematch') {
        if (saved.state && this.module().result(saved.state) && !saved.tournament) { this.start(); await this.commit() }
      } else if (message.t === 'action') {
        if (!saved.state) throw new Error('Oyun başlamadı.')
        const game = this.module()
        rulePlayable(game.turn(saved.state) === seat, 'Sıra sende değil.')
        saved.state = game.apply(saved.state, seat, game.parse(message.action), secureRandom)
        this.count(seat)
        await this.commit()
      }
    } catch (error) {
      socket.send(JSON.stringify({ t: 'error', message: error instanceof Error ? error.message : 'Hamle yapılamadı.' }))
    }
  }

  async webSocketClose() { await this.commit() }
  async webSocketError() { await this.commit() }

  /** Süre dolan ya da bilgisayarın oynadığı koltuk için hamle. */
  async alarm() {
    const saved = this.saved
    if (!saved?.state) return
    const game = this.module()
    const seat = game.turn(saved.state)
    if (seat < 0) return
    const human = saved.seats[seat] !== null
    const level: Level = human ? 'orta' : saved.level
    try { saved.state = game.apply(saved.state, seat, game.bot(saved.state, seat, level, secureRandom), secureRandom); this.count(seat) } catch (error) { console.error('bot', error); this.ctx.waitUntil(logError(this.env, 'masa bilgisayar hamlesi', error)) }
    await this.commit()
  }

  private async record() {
    const saved = this.saved!
    const result = this.module().result(saved.state)
    if (!result || saved.recorded || !this.env.DB) return
    saved.recorded = true
    const seats = saved.seats.flatMap((s, seat) => (s ? [{
      okeyToken: s.token, seat, name: s.name, score: Math.round(result.scores[seat] ?? 0),
      outcome: (result.winners.length === 0 ? 'draw' : result.winners.includes(seat) ? 'win' : 'loss') as 'win' | 'loss' | 'draw',
    }] : []))
    if (!seats.length) return
    try {
      await recordMatch(this.env.DB, { id: `${saved.game}:${saved.code}:${saved.openedAt}:${saved.hand}`, game: saved.game, code: saved.code, seats, detail: { reason: result.reason, players: saved.players, bots: saved.seats.filter((s) => !s).length } })
    } catch (error) { console.error('maç kaydı', error); await logError(this.env, 'maç kaydı', error) }
    if (saved.tournament) {
      // Beraberlikte turnuva maçı yeniden oynanır; kazanan bir sonraki tura geçer.
      if (result.winners.length !== 1) { this.start(); return }
      const winner = saved.seats[result.winners[0]]?.pid
      if (winner) await reportTournament(this.env.DB, saved.code, winner).catch((error) => console.error('turnuva', error))
    }
  }

  private async commit(reschedule = true) {
    const saved = this.saved
    if (!saved) return
    const game = this.module()
    if (saved.state && game.result(saved.state)) { if (!saved.endedAt) saved.endedAt = Date.now(); await this.record() }
    if (reschedule) {
      const seat = saved.state ? game.turn(saved.state) : -1
      if (seat < 0) { saved.deadline = 0; await this.ctx.storage.deleteAlarm() }
      else {
        const human = saved.seats[seat] !== null
        const wait = !human ? BOT_DELAY : this.connected(seat) ? TURN_LIMIT : AWAY_LIMIT
        saved.deadline = Date.now() + wait
        await this.ctx.storage.setAlarm(saved.deadline)
      }
    }
    await this.ctx.storage.put('table', saved)
    const names = saved.seats.map((s, i) => s?.name ?? BOT_NAMES[i])
    const pids = saved.seats.map((s) => s?.pid ?? null)
    const online = saved.seats.map((_, i) => this.connected(i))
    const spectators = this.ctx.getWebSockets('izle').length
    const base = { t: 'state', game: saved.game, code: saved.code, players: saved.players, started: Boolean(saved.state), names, pids, online, chat: saved.chat, deadline: saved.deadline, spectators,
      summary: { moves: saved.moves ?? [], seconds: saved.started ? Math.round(((saved.endedAt || Date.now()) - saved.started) / 1000) : 0 }, tournament: saved.tournament?.tid ?? null }
    for (let seat = 0; seat < saved.players; seat += 1) {
      const sockets = this.ctx.getWebSockets(`s${seat}`)
      if (!sockets.length) continue
      const data = JSON.stringify({ ...base, seat, view: saved.state ? game.view(saved.state, seat) : null })
      for (const s of sockets) if (s.readyState === WebSocket.OPEN) s.send(data)
    }
    const watchers = this.ctx.getWebSockets('izle')
    if (watchers.length) {
      const data = JSON.stringify({ ...base, seat: null, view: saved.state ? game.view(saved.state, null) : null })
      for (const s of watchers) if (s.readyState === WebSocket.OPEN) s.send(data)
    }
    const players = saved.seats.flatMap((s, i) => (s && online[i] ? [s.name] : []))
    this.ctx.waitUntil(this.env.GAME_DIRECTORY.get(this.env.GAME_DIRECTORY.idFromName('masalar')).report({
      game: saved.game, code: saved.code, players, seats: saved.players, playing: Boolean(saved.state && !game.result(saved.state)), spectators,
    }).catch(() => undefined))
  }
}

function rulePlayable(ok: boolean, message: string) { if (!ok) throw new Error(message) }
