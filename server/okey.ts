import { addTotals, apply, botTurn, createMatch, PenaltyError, turnSeat, viewFor, type Action, type Kind, type Match, type TableRules, type Totals } from '../src/okey/shared/match'
import { opId, payouts } from '../src/okey/shared/payouts'
import { publicTop, updateTop, type TopRow } from '../src/site/leaderboard'
import { guestFor, recordMatch, redeemTicket } from './platform/players'
import { STAKES, START_CHIPS, type ChatLine, type ClientMessage, type Profile } from '../src/okey/shared/protocol'

import { reportTable, type SalonEnv } from './salons'
import { cleanChat } from '../src/site/chat'
import { addPlay, istanbulDay, MAX_GAP_MS, type PlayState } from '../src/site/playtime'
import { bonusFor, freshDaily, levelOf, levelReward, NEW_YEAR, newYearState, QUESTS, settleQuests, spinIndex, weekOf, WHEEL, XP_HAND, XP_WIN, xpForLevel, yesterdayOf } from '../src/site/rewards'
import { logError } from './monitor'

export interface OkeyEnv extends SalonEnv { OKEY_TABLES: DurableObjectNamespace; OKEY_PROFILES: DurableObjectNamespace; DB?: D1Database }
type Env = OkeyEnv

const TOKEN = /^[a-z0-9-]{16,64}$/i
const cleanName = (value: unknown) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, 16) || 'Oyuncu'
const json = (data: unknown, status = 200) => Response.json(data, { status })
/** Taş karma ve botların rastgele seçimi için güvenli rastgele sayı (Math.random tahmin edilebilir). */
const secureRandom = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32
/** İşlem kimlikleri bu süre saklanır; aynı işlem bu süre içinde tekrar gelirse uygulanmaz. */
const OP_KEEP_MS = 7 * 86_400_000

/** Okey ve 101 istekleri. Bu oyunlara ait olmayan bir yol için null döner. */
export async function okeyFetch(request: Request, env: Env): Promise<Response | null> {
  const url = new URL(request.url)
  const table = url.pathname.match(/^\/ws\/(okey|101)\/([A-Z0-9]{6})$/)
  if (table) {
    const stub = env.OKEY_TABLES.get(env.OKEY_TABLES.idFromName(`${table[1]}:${table[2]}`))
    const ticket = url.searchParams.get('bilet')
    if (ticket && env.DB) {
      // Bilet oyuncunun anahtarına çevrilir; anahtar yalnızca Worker ile masa arasında kalır.
      const player = await redeemTicket(env.DB, ticket)
      const inner = new URL(request.url)
      inner.searchParams.delete('bilet')
      inner.searchParams.set('token', player?.okey_token ?? '')
      return stub.fetch(new Request(inner, request))
    }
    return stub.fetch(request)
  }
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

  /** Haftalık sıralamaya puan ekler: oynanan el 1, kazanılan el 3 puan. */
  private async addWeek(token: string, name: string, points: number) {
    const key = `w:${weekOf(Date.now())}:${token}`
    const row = (await this.state.storage.get<{ name: string; points: number }>(key)) ?? { name, points: 0 }
    row.name = name
    row.points += points
    await this.state.storage.put(key, row)
  }

  /** Sıralama önbelleği; yoksa (ilk kez) bütün profillerden bir kez kurulur. */
  private async top(): Promise<TopRow[]> {
    const saved = await this.state.storage.get<TopRow[]>('top')
    if (saved) return saved
    let top: TopRow[] = []
    const all = await this.state.storage.list<Profile>({ prefix: 'p:' })
    for (const [key, p] of all) top = updateTop(top, { token: key.slice(2), name: p.name, chips: p.chips })
    await this.state.storage.put('top', top)
    return top
  }

  /** Günde bir kez eski işlem kimliklerini siler. */
  async alarm() {
    const cutoff = Date.now() - OP_KEEP_MS
    const ops = await this.state.storage.list<number>({ prefix: 'op:', limit: 5000 })
    const old = [...ops].filter(([, at]) => at < cutoff).map(([key]) => key)
    for (let i = 0; i < old.length; i += 128) await this.state.storage.delete(old.slice(i, i + 128))
    await this.state.storage.setAlarm(Date.now() + 86_400_000)
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url)
    if (url.pathname === '/api/leaderboard') return json(publicTop(await this.top()))
    if (url.pathname === '/internal/export') {
      const [profiles, weeks] = await Promise.all([
        this.state.storage.list<Profile>({ prefix: 'p:' }), this.state.storage.list({ prefix: 'w:' }),
      ])
      return json({ profiles: Object.fromEntries(profiles), weekly: Object.fromEntries(weeks) })
    }
    if (url.pathname === '/internal/sil' && request.method === 'POST') {
      // KVKK: oyuncunun çip profili, haftalık puanları ve sıralamadaki satırı silinir.
      const token = String((await request.json<{ token?: string }>().catch(() => ({} as { token?: string }))).token ?? '')
      if (!TOKEN.test(token)) return json({ error: 'Geçersiz oyuncu anahtarı.' }, 400)
      const weeks = [...(await this.state.storage.list({ prefix: 'w:' })).keys()].filter((k) => k.endsWith(`:${token}`))
      const keys = [`p:${token}`, ...weeks]
      for (let i = 0; i < keys.length; i += 128) await this.state.storage.delete(keys.slice(i, i + 128))
      await this.state.storage.put('top', (await this.top()).filter((r) => r.token !== token))
      return json({ ok: true })
    }
    if (url.pathname === '/api/haftalik') {
      const week = weekOf(Date.now())
      const rows = await this.state.storage.list<{ name: string; points: number }>({ prefix: `w:${week}:` })
      return json({ week, top: [...rows.values()].sort((a, b) => b.points - a.points).slice(0, 10) })
    }
    const body = request.method === 'POST' ? await request.json<Record<string, unknown>>() : {}
    const token = String(body.token ?? url.searchParams.get('token') ?? '')
    if (!TOKEN.test(token)) return json({ error: 'Geçersiz oyuncu anahtarı.' }, 400)
    const key = `p:${token}`
    const now = Date.now()
    const today = istanbulDay(now)
    const profile = (await this.state.storage.get<Profile>(key)) ?? { name: 'Oyuncu', chips: START_CHIPS, wins: 0, played: 0, bonusDay: '' }
    if (body.name !== undefined) profile.name = cleanName(body.name)
    profile.daily = freshDaily(today, profile.daily)
    profile.xp ??= profile.played * XP_HAND + profile.wins * XP_WIN
    profile.level ??= levelOf(profile.xp)
    let award = 0
    let prize: number | null = null
    let week = 0
    // Masa nesnelerinden gelen çip işlemleri tekil kimlik taşır: aynı istek ikinci kez gelirse çip tekrar yazılmaz.
    const op = url.pathname.startsWith('/internal/') && typeof body.op === 'string' && body.op.length <= 120 ? body.op : ''
    const replay = op ? (await this.state.storage.get<number>(`op:${op}`)) !== undefined : false

    if (url.pathname === '/api/bonus' && profile.bonusDay !== today) {
      profile.streak = profile.bonusDay === yesterdayOf(today) ? (profile.streak ?? 0) + 1 : 1
      profile.chips += bonusFor(profile.streak)
      profile.bonusDay = today
    }
    if (url.pathname === '/api/cark' && profile.wheelDay !== today) {
      const index = spinIndex(crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32)
      prize = index
      profile.chips += WHEEL[index].chips
      profile.wheelDay = today
    }
    if (url.pathname === '/api/hediye') {
      const ny = newYearState(now)
      profile.gifts ??= []
      if (ny.giftOpen && !profile.gifts.includes(NEW_YEAR.id)) { profile.gifts.push(NEW_YEAR.id); profile.chips += NEW_YEAR.chips }
    }
    // Aşağıdaki yollar yalnızca masa nesnelerinden çağrılır; Worker dışarıdan yönlendirmez.
    if (url.pathname === '/internal/charge' && !replay) {
      const stake = Number(body.stake)
      if (profile.chips < stake) return json({ error: 'Çipin yetmiyor. Günlük bonusunu al.' }, 402)
      profile.chips -= stake
      profile.played += 1
      profile.daily.hands += 1
      profile.xp += XP_HAND
      week += 1
    }
    if (url.pathname === '/internal/play') {
      const result = addPlay(profile.play, now, Number(body.ms))
      profile.play = result.play
      award = result.award
      profile.chips += award
    }
    if (url.pathname === '/internal/pay' && !replay) {
      profile.chips += Number(body.amount)
      if (body.win) { profile.wins += 1; profile.daily.wins += 1; profile.xp += XP_WIN; week += 3 }
    }
    if (url.pathname === '/internal/result' && !replay) {
      // Tavla: el sonucu (çip bahsi yok).
      profile.played += 1
      profile.daily.hands += 1
      profile.xp += XP_HAND
      week += 1
      if (body.win) { profile.wins += 1; profile.daily.wins += 1; profile.xp += XP_WIN; week += 3 }
    }
    const playMin = profile.play?.day === today ? Math.floor(profile.play.ms / 60_000) : 0
    profile.chips += settleQuests(profile.daily, playMin)
    while (levelOf(profile.xp) > profile.level) { profile.level += 1; profile.chips += levelReward(profile.level) }
    const writes: Record<string, unknown> = { [key]: profile }
    if (op && !replay) writes[`op:${op}`] = now
    await this.state.storage.put(writes)
    if (week) await this.addWeek(token, profile.name, week)
    const top = await this.top()
    const nextTop = updateTop(top, { token, name: profile.name, chips: profile.chips })
    if (nextTop !== top) await this.state.storage.put('top', nextTop)
    if ((await this.state.storage.getAlarm()) === null) await this.state.storage.setAlarm(now + 86_400_000)

    const ny = newYearState(now)
    const streakNext = profile.bonusDay === yesterdayOf(today) ? (profile.streak ?? 0) + 1 : 1
    return json({
      ...profile,
      bonusReady: profile.bonusDay !== today,
      bonusNext: bonusFor(profile.bonusDay === today ? (profile.streak ?? 1) + 1 : streakNext),
      wheelReady: profile.wheelDay !== today,
      prize,
      quests: QUESTS.map((q) => ({ id: q.id, title: q.title, goal: q.goal, reward: q.reward, progress: Math.min(q.of(profile.daily!, playMin), q.goal), done: profile.daily!.done.includes(q.id) })),
      levelFrom: xpForLevel(profile.level), levelTo: xpForLevel(profile.level + 1),
      newYear: { theme: ny.theme, giftOpen: ny.giftOpen, claimed: (profile.gifts ?? []).includes(NEW_YEAR.id), chips: NEW_YEAR.chips },
      award,
    })
  }
}

interface Seat { token: string; name: string; paid: boolean; /** Platform oyuncu kimliği (sohbette engelleme ve şikâyet için). */ pid?: string }
interface Saved {
  kind: Kind; stake: number; match: Match; seats: (Seat | null)[]; chat: ChatLine[]; settled: boolean; deadline: number; code?: string; rules?: TableRules; totals?: Totals
  /** Kaçıncı el (işlem kimliği için). Eski kayıtlarda yok, 1 sayılır. */
  hand?: number
  /** Masanın açıldığı an; maç kimliği masa yeniden açılınca çakışmasın diye. */
  openedAt?: number
  /** Bu elin ödemesi yapılmış koltuklar; ödeme yarıda kalırsa kalanlar tekrar denenir. */
  paidOut?: number[]
  totalsDone?: boolean
  /** Koltukların son hamle ve son sohbet zamanı; nesne uyuyup uyanınca sıfırlanmasın diye kayıtta. */
  activeAt?: Record<number, number>
  chatAt?: Record<number, number>
}
const BOT_NAMES = ['Arda (bot)', 'Deniz (bot)', 'Emre (bot)', 'Ece (bot)']
const BOT_DELAY = 900
const TURN_LIMIT = 60_000

export class OkeyTable {
  private saved: Saved | null = null
  private lastReport = ''
  // Oynama süresi ödülünün ekranda gösterilen durumu (profilden her hamlede yeniden gelir).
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
        const charge = await this.profile('/internal/charge', { token, name, stake, op: opId(`${kind}:${code}`, 1, seat, 'charge') })
        if (!charge.ok) return refuse('Bu masa için çipin yetmiyor. Günlük bonusunu al.')
        paid = true
        const rules: TableRules = kind === '101'
          ? { folding: url.searchParams.get('kat') === '1', assisted: url.searchParams.get('yardim') !== '0', partners: url.searchParams.get('esli') === '1' }
          : {}
        this.saved ??= { kind, stake, match: createMatch(kind, rules, secureRandom), seats: [null, null, null, null], chat: [], settled: false, deadline: 0, rules, hand: 1, openedAt: Date.now() }
      }
      this.saved.seats[seat] = { token, name, paid }
      this.saved.code ??= code
    } else {
      this.saved!.seats[seat]!.name = name
    }

    if (this.env.DB && !this.saved!.seats[seat]!.pid) {
      try { this.saved!.seats[seat]!.pid = (await guestFor(this.env.DB, token, '', name)).id } catch (error) { console.error('oyuncu kimliği', error) }
    }
    for (const old of this.state.getWebSockets(String(seat))) old.close(1000, 'başka sekme')
    this.state.acceptWebSocket(pair[1], [String(seat)])
    this.saved!.activeAt = { ...this.saved!.activeAt, [seat]: Date.now() }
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
        if (!text || now - (saved.chatAt?.[seat] ?? 0) < 1000) return
        saved.chatAt = { ...saved.chatAt, [seat]: now }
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
      if (error instanceof PenaltyError) { saved.match = error.match; await this.commit(false) }
      socket.send(JSON.stringify({ t: 'error', message: error instanceof Error ? error.message : 'Hamle yapılamadı.' }))
    }
  }

  /** Oyuncunun kendi yaptığı hamle: son hamleden bu yana geçen süre (en fazla 2 dakika) ödül süresine eklenir. */
  private async activity(seat: number) {
    const saved = this.saved
    if (!saved) return
    const now = Date.now()
    const gap = Math.min(now - (saved.activeAt?.[seat] ?? now), MAX_GAP_MS)
    saved.activeAt = { ...saved.activeAt, [seat]: now }
    if (gap >= 1000) await this.creditPlay(seat, gap)
  }

  private tableId() { return `${this.saved!.kind}:${this.saved!.code ?? 'masa'}` }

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
    saved.match = createMatch(saved.kind, saved.rules, secureRandom)
    saved.settled = false
    saved.paidOut = []
    saved.totalsDone = false
    saved.hand = (saved.hand ?? 1) + 1
    for (let seat = 0; seat < 4; seat += 1) {
      const player = saved.seats[seat]
      if (!player) continue
      if (!this.connected(seat)) { saved.seats[seat] = null; continue }
      player.paid = await this.profile('/internal/charge', { token: player.token, stake: saved.stake, op: opId(this.tableId(), saved.hand, seat, 'charge') })
        .then((r) => r.ok).catch(() => false)
    }
    await this.commit()
  }

  async webSocketClose() { await this.commit() }
  async webSocketError() { await this.commit() }

  private async settle() {
    const saved = this.saved!
    if (saved.settled || !saved.match.game.finished) return
    const result = viewFor(saved.match, 0).result
    const winner = result?.winner ?? null
    if (result && !saved.totalsDone) { saved.totals = addTotals(saved.totals, result.scores); saved.totalsDone = true }
    // Her ödeme tekil işlem kimliğiyle gider; yarıda kalan ödeme sonraki denemede tamamlanır, iki kez yazılmaz.
    const list = payouts(winner, saved.seats.map((s) => Boolean(s?.paid)), saved.stake, saved.rules?.partners === true)
    const done = new Set(saved.paidOut ?? [])
    for (const p of list) {
      const player = saved.seats[p.seat]
      if (done.has(p.seat) || !player) continue
      try {
        const response = await this.profile('/internal/pay', { token: player.token, amount: p.amount, win: p.win, op: opId(this.tableId(), saved.hand ?? 1, p.seat, 'pay') })
        if (response.ok) done.add(p.seat)
      } catch (error) { console.error('ödeme', error); await logError(this.env, 'okey çip ödemesi', error) }
    }
    saved.paidOut = [...done]
    saved.settled = list.every((p) => done.has(p.seat))
    if (saved.settled) await this.record(winner, result?.scores ?? [])
  }

  /** Biten eli ortak maç geçmişine yazar (botlar yazılmaz). Geçmiş yazılamazsa oyun durmaz. */
  private async record(winner: number | null, scores: number[]) {
    const saved = this.saved!
    if (!this.env.DB) return
    const seats = saved.seats.flatMap((s, seat) => (s ? [{
      okeyToken: s.token, seat, name: s.name, score: Number(scores[seat] ?? 0),
      outcome: (winner === null ? 'draw' : winner === seat || (saved.rules?.partners && (winner + 2) % 4 === seat) ? 'win' : 'loss') as 'win' | 'loss' | 'draw',
    }] : []))
    if (!seats.length) return
    try {
      await recordMatch(this.env.DB, { id: `${this.tableId()}:${saved.openedAt ?? 0}:${saved.hand ?? 1}`, game: saved.kind, code: saved.code ?? '', seats, detail: { stake: saved.stake, rules: saved.rules ?? {} } })
    } catch (error) { console.error('maç geçmişi', error); await logError(this.env, 'okey maç kaydı', error) }
  }

  private async commit(reschedule = true) {
    const saved = this.saved
    if (!saved) return
    await this.settle()
    if (reschedule) {
      const turn = turnSeat(saved.match)
      const anyone = this.state.getWebSockets().some((s) => s.readyState === WebSocket.OPEN)
      if (saved.match.game.finished && !saved.settled) { saved.deadline = 0; await this.state.storage.setAlarm(Date.now() + 5000) }
      else if (saved.match.game.finished || !anyone) { saved.deadline = 0; await this.state.storage.deleteAlarm() }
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
      const data = JSON.stringify({ t: 'state', view: viewFor(saved.match, seat), names, pids: saved.seats.map((s) => s?.pid ?? null), chat: saved.chat, stake: saved.stake, deadline: saved.deadline, play: this.plays.get(seat) ?? null, totals: saved.totals ?? null })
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
