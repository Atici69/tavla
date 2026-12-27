import { apply, botTurn, createMatch, turnSeat, viewFor, type Action, type Kind, type Match } from '../src/okey/shared/match'
import { DAILY_BONUS, STAKES, START_CHIPS, type ChatLine, type ClientMessage, type Profile } from '../src/okey/shared/protocol'

import { reportTable, type SalonEnv } from './salons'
import { cleanChat } from '../src/site/chat'
import { addPlay, MAX_GAP_MS, type PlayState } from '../src/site/playtime'

export interface OkeyEnv extends SalonEnv { OKEY_TABLES: DurableObjectNamespace; OKEY_PROFILES: DurableObjectNamespace }
type Env = OkeyEnv

const TOKEN = /^[a-z0-9-]{16,64}$/i
const cleanName = (value: unknown) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, 16) || 'Oyuncu'
const json = (data: unknown, status = 200) => Response.json(data, { status })

/** Okey ve 101 istekleri. Bu oyunlara ait olmayan bir yol için null döner. */
export async function okeyFetch(request: Request, env: Env): Promise<Response | null> {
  const url = new URL(request.url)
  const table = url.pathname.match(/^\/ws\/(okey|101)\/([A-Z0-9]{6})$/)
  if (table) return env.OKEY_TABLES.get(env.OKEY_TABLES.idFromName(`${table[1]}:${table[2]}`)).fetch(request)
  if (url.pathname.startsWith('/api/okey/')) {
    const inner = new URL(request.url)
    inner.pathname = url.pathname.replace('/api/okey/', '/api/')
    return env.OKEY_PROFILES.get(env.OKEY_PROFILES.idFromName('all')).fetch(new Request(inner, request))
  }
  return null
}

/** Sanal çip defteri. Çipler satın alınamaz ve paraya çevrilemez. */
export class OkeyProfiles {
  constructor(private state: DurableObjectState) {}

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url)
    if (url.pathname === '/api/leaderboard') {
      const all = await this.state.storage.list<Profile>({ prefix: 'p:' })
      return json([...all.values()].sort((a, b) => b.chips - a.chips).slice(0, 10))
    }
    const body = request.method === 'POST' ? await request.json<Record<string, unknown>>() : {}
    const token = String(body.token ?? url.searchParams.get('token') ?? '')
    if (!TOKEN.test(token)) return json({ error: 'Geçersiz oyuncu anahtarı.' }, 400)
    const key = `p:${token}`
    const today = new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10)
    const profile = (await this.state.storage.get<Profile>(key)) ?? { name: 'Oyuncu', chips: START_CHIPS, wins: 0, played: 0, bonusDay: '' }
    if (body.name !== undefined) profile.name = cleanName(body.name)
    if (url.pathname === '/api/bonus' && profile.bonusDay !== today) {
      profile.chips += DAILY_BONUS
      profile.bonusDay = today
    }
    // Aşağıdaki iki yol yalnızca masa nesnesinden çağrılır; Worker dışarıdan yönlendirmez.
    if (url.pathname === '/internal/charge') {
      const stake = Number(body.stake)
      if (profile.chips < stake) return json({ error: 'Çipin yetmiyor. Günlük bonusunu al.' }, 402)
      profile.chips -= stake
      profile.played += 1
    }
    let award = 0
    if (url.pathname === '/internal/play') {
      const result = addPlay(profile.play, Date.now(), Number(body.ms))
      profile.play = result.play
      award = result.award
      profile.chips += award
    }
    if (url.pathname === '/internal/pay') {
      profile.chips += Number(body.amount)
      if (body.win) profile.wins += 1
    }
    await this.state.storage.put(key, profile)
    return json({ ...profile, bonusReady: profile.bonusDay !== today, award })
  }
}

interface Seat { token: string; name: string; paid: boolean }
interface Saved { kind: Kind; stake: number; match: Match; seats: (Seat | null)[]; chat: ChatLine[]; settled: boolean; deadline: number; code?: string }
const BOT_NAMES = ['Arda (bot)', 'Deniz (bot)', 'Emre (bot)', 'Ece (bot)']
const BOT_DELAY = 900
const TURN_LIMIT = 60_000

export class OkeyTable {
  private saved: Saved | null = null
  private lastChat = new Map<number, number>()
  private lastReport = ''
  // Oynama süresi ödülü: koltuğun son hamlesi ve profilden gelen süre durumu (yalnızca bellekte).
  private lastActive = new Map<number, number>()
  private plays = new Map<number, { ms: number; tier: number; chips: number; award: number; awardAt: number }>()

  constructor(private state: DurableObjectState, private env: Env) {
    state.blockConcurrencyWhile(async () => { this.saved = (await state.storage.get<Saved>('table')) ?? null })
  }

  private async profile(path: string, body: object): Promise<Response> {
    const stub = this.env.OKEY_PROFILES.get(this.env.OKEY_PROFILES.idFromName('all'))
    return stub.fetch(`https://profiles${path}`, { method: 'POST', body: JSON.stringify(body) })
  }

  private connected(seat: number) {
    return this.state.getWebSockets(String(seat)).some((socket) => socket.readyState === WebSocket.OPEN)
  }

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('websocket gerekli', { status: 426 })
    const url = new URL(request.url)
    const kind = url.pathname.split('/')[2] as Kind
    const code = url.pathname.split('/')[3] ?? ''
    const token = url.searchParams.get('token') ?? ''
    const name = cleanName(url.searchParams.get('name'))
    if (!TOKEN.test(token)) return new Response('geçersiz', { status: 400 })

    const pair = new WebSocketPair()
    const refuse = (message: string) => {
      pair[1].accept()
      pair[1].send(JSON.stringify({ t: 'fatal', message }))
      pair[1].close(1000)
      return new Response(null, { status: 101, webSocket: pair[0] })
    }

    const requested = Number(url.searchParams.get('stake'))
    const stake = this.saved?.stake ?? (STAKES.includes(requested) ? requested : STAKES[0])
    let seat = this.saved?.seats.findIndex((s) => s?.token === token) ?? -1
    if (seat < 0) {
      seat = this.saved ? this.saved.seats.findIndex((s) => s === null) : 0
      if (seat < 0) return refuse('Masa dolu.')
      // Elin ortasında bot koltuğunu devralan oyuncu bu el için ödeme yapmaz.
      let paid = false
      if (!this.saved) {
        const charge = await this.profile('/internal/charge', { token, name, stake })
        if (!charge.ok) return refuse('Bu masa için çipin yetmiyor. Günlük bonusunu al.')
        paid = true
        this.saved ??= { kind, stake, match: createMatch(kind), seats: [null, null, null, null], chat: [], settled: false, deadline: 0 }
      }
      this.saved.seats[seat] = { token, name, paid }
      this.saved.code ??= code
    } else {
      this.saved!.seats[seat]!.name = name
    }

    for (const old of this.state.getWebSockets(String(seat))) old.close(1000, 'başka sekme')
    this.state.acceptWebSocket(pair[1], [String(seat)])
    this.lastActive.set(seat, Date.now())
    await this.creditPlay(seat, 0)
    await this.commit()
    return new Response(null, { status: 101, webSocket: pair[0] })
  }

  async webSocketMessage(socket: WebSocket, raw: string | ArrayBuffer) {
    const saved = this.saved
    if (!saved || typeof raw !== 'string' || raw.length > 4000) return
    const seat = Number(this.state.getTags(socket)[0])
    try {
      const message = JSON.parse(raw) as ClientMessage
      if (message.t === 'chat') {
        const text = cleanChat(message.text)
        const now = Date.now()
        if (!text || now - (this.lastChat.get(seat) ?? 0) < 1000) return
        this.lastChat.set(seat, now)
        saved.chat = [...saved.chat, { seat, name: saved.seats[seat]!.name, text, at: now }].slice(-40)
        await this.commit(false)
      } else if (message.t === 'action') {
        if (saved.match.game.finished) return
        saved.match = apply(saved.match, seat, message.action as Action)
        await this.activity(seat)
        await this.commit()
      } else if (message.t === 'next' && saved.match.game.finished) {
        await this.activity(seat)
        await this.newHand()
      }
    } catch (error) {
      socket.send(JSON.stringify({ t: 'error', message: error instanceof Error ? error.message : 'Hamle yapılamadı.' }))
    }
  }

  /** Oyuncunun kendi yaptığı hamle: son hamleden bu yana geçen süre (en fazla 2 dakika) ödül süresine eklenir. */
  private async activity(seat: number) {
    const now = Date.now()
    const gap = Math.min(now - (this.lastActive.get(seat) ?? now), MAX_GAP_MS)
    this.lastActive.set(seat, now)
    if (gap >= 1000) await this.creditPlay(seat, gap)
  }

  private async creditPlay(seat: number, ms: number) {
    const player = this.saved?.seats[seat]
    if (!player) return
    try {
      const response = await this.profile('/internal/play', { token: player.token, ms })
      if (!response.ok) return
      const p = await response.json<Profile & { play?: PlayState; award: number }>()
      const before = this.plays.get(seat)
      this.plays.set(seat, {
        ms: p.play?.ms ?? 0, tier: p.play?.tier ?? 0, chips: p.chips,
        award: p.award || (before?.award ?? 0), awardAt: p.award ? Date.now() : (before?.awardAt ?? 0),
      })
    } catch { /* ödül sayacı oyunu durdurmaz */ }
  }

  private async newHand() {
    const saved = this.saved!
    saved.match = createMatch(saved.kind)
    saved.settled = false
    for (let seat = 0; seat < 4; seat += 1) {
      const player = saved.seats[seat]
      if (!player) continue
      if (!this.connected(seat)) { saved.seats[seat] = null; continue }
      player.paid = (await this.profile('/internal/charge', { token: player.token, stake: saved.stake })).ok
    }
    await this.commit()
  }

  async webSocketClose() { await this.commit() }
  async webSocketError() { await this.commit() }

  private async settle() {
    const saved = this.saved!
    if (saved.settled || !saved.match.game.finished) return
    saved.settled = true
    const winner = viewFor(saved.match, 0).result?.winner ?? null
    for (let seat = 0; seat < 4; seat += 1) {
      const player = saved.seats[seat]
      if (!player?.paid) continue
      if (winner === null) await this.profile('/internal/pay', { token: player.token, amount: saved.stake })
      else if (winner === seat) await this.profile('/internal/pay', { token: player.token, amount: saved.stake * 4, win: true })
    }
  }

  private async commit(reschedule = true) {
    const saved = this.saved
    if (!saved) return
    await this.settle()
    if (reschedule) {
      const turn = turnSeat(saved.match)
      const anyone = this.state.getWebSockets().some((s) => s.readyState === WebSocket.OPEN)
      if (saved.match.game.finished || !anyone) { saved.deadline = 0; await this.state.storage.deleteAlarm() }
      else {
        saved.deadline = Date.now() + (saved.seats[turn] && this.connected(turn) ? TURN_LIMIT : BOT_DELAY)
        await this.state.storage.setAlarm(saved.deadline)
      }
    }
    await this.state.storage.put('table', saved)
    // Salon listesindeki doluluk; yalnızca değişince bildirilir.
    const players = saved.seats.flatMap((s, i) => (s && this.connected(i) ? [s.name] : []))
    const signature = JSON.stringify([players, saved.match.game.finished])
    if (saved.code && signature !== this.lastReport) {
      this.lastReport = signature
      this.state.waitUntil(reportTable(this.env, { game: saved.kind, code: saved.code, players, playing: !saved.match.game.finished }))
    }
    const names = saved.seats.map((s, i) => s?.name ?? BOT_NAMES[i])
    for (let seat = 0; seat < 4; seat += 1) {
      const data = JSON.stringify({ t: 'state', view: viewFor(saved.match, seat), names, chat: saved.chat, stake: saved.stake, deadline: saved.deadline, play: this.plays.get(seat) ?? null })
      for (const socket of this.state.getWebSockets(String(seat))) {
        if (socket.readyState === WebSocket.OPEN) socket.send(data)
      }
    }
  }

  async alarm() {
    if (!this.saved) return
    this.saved.match = botTurn(this.saved.match)
    await this.commit()
  }
}
