/**
 * Gerçek Worker'a (wrangler dev, yerel Durable Object'ler) karşı uçtan uca tavla testi.
 * Normal `npm test` sırasında atlanır. Çalıştırmak için:
 *   npm run build && npx wrangler dev --port 8787   (ayrı terminalde)
 *   E2E_URL=http://127.0.0.1:8787 npx vitest run src/e2e
 */
import { describe, expect, it } from 'vitest'
import { getLegalNextMoves } from '../shared/engine'
import type { ClientMessage, RoomView, ServerMessage } from '../shared/room'

const BASE = process.env.E2E_URL ?? ''
const WS = BASE.replace(/^http/, 'ws')
const PHASE = process.env.E2E_PHASE ?? 'full'
const run = describe.skipIf(!BASE)

type Incoming = ServerMessage | { type: 'raw'; data: string }

class Client {
  ws: WebSocket
  inbox: Incoming[] = []
  closed: { code: number } | null = null
  latest: RoomView | null = null
  private waiters: (() => void)[] = []

  constructor(path: string) {
    this.ws = new WebSocket(`${WS}${path}`)
    this.ws.onmessage = (event) => {
      const data = String(event.data)
      let message: Incoming
      try { message = JSON.parse(data) as ServerMessage } catch { message = { type: 'raw', data } }
      if (message.type === 'state') this.latest = message.room
      this.inbox.push(message)
      this.waiters.splice(0).forEach((w) => w())
    }
    this.ws.onclose = (event) => { this.closed = { code: event.code }; this.waiters.splice(0).forEach((w) => w()) }
  }

  open() {
    return new Promise<void>((resolve, reject) => {
      if (this.ws.readyState === WebSocket.OPEN) return resolve()
      this.ws.onopen = () => resolve()
      this.ws.onerror = () => reject(new Error('bağlantı kurulamadı'))
    })
  }

  send(message: ClientMessage | string) { this.ws.send(typeof message === 'string' ? message : JSON.stringify(message)) }

  async until<T>(check: () => T | null | undefined | false, ms = 5000): Promise<T> {
    const end = Date.now() + ms
    for (;;) {
      const value = check()
      if (value) return value
      if (Date.now() > end) throw new Error('zaman aşımı')
      await new Promise<void>((resolve) => { this.waiters.push(resolve); setTimeout(resolve, 100) })
    }
  }

  close() { this.ws.close() }
}

const token = (tag: string) => `${tag}-${'x'.repeat(20)}`.slice(0, 24)
const code = () => Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('')

async function seat(room: string, tok: string, name: string, create: boolean) {
  const c = new Client(`/ws/${room}`)
  await c.open()
  c.send({ type: 'join', token: tok, name, create })
  await c.until(() => c.latest)
  return c
}

/** Sırası gelen taraf rastgele kurala uygun hamleler yapar; el bitene kadar sürer. */
async function playOut(players: Record<'white' | 'black', Client>) {
  for (let step = 0; step < 4000; step += 1) {
    const view = players.white.latest!
    const game = view.game!
    if (game.winner) return game.winner
    const mover = players[game.currentPlayer]
    const before = JSON.stringify(mover.latest)
    const moves = getLegalNextMoves(game)
    mover.send(game.dice.length === 0 ? { type: 'roll' } : moves.length ? { type: 'move', move: moves[Math.floor(Math.random() * moves.length)] } : { type: 'pass' })
    await mover.until(() => JSON.stringify(mover.latest) !== before)
    await players.white.until(() => JSON.stringify(players.white.latest?.game) === JSON.stringify(mover.latest?.game))
  }
  throw new Error('el bitmedi')
}

run('uçtan uca tavla (yerel Worker)', () => {
  it.runIf(PHASE === 'seed')('eski sürümde bir el oynanır (veri taşıma testi için)', async () => {
    const room = code()
    const a = await seat(room, token('eskia'), 'EskiA', true)
    const b = await seat(room, token('eskib'), 'EskiB', false)
    b.send({ type: 'resign' })
    await a.until(() => a.latest?.game?.winner)
    const profile = await (await fetch(`${BASE}/api/profile?token=${token('eskia')}`)).json() as { wins: number }
    expect(profile.wins).toBe(1)
    a.close(); b.close()
  })

  it.runIf(PHASE === 'verify')('eski sürümün profilleri yeni sürümde okunur ve üzerine işlenir', async () => {
    const before = await (await fetch(`${BASE}/api/profile?token=${token('eskia')}`)).json() as { wins: number; rating: number }
    expect(before.wins).toBe(1)
    const board = await (await fetch(`${BASE}/api/leaderboard`)).json() as { name: string }[]
    expect(board.map((r) => r.name)).toContain('EskiA')
    const room = code()
    const a = await seat(room, token('eskia'), 'EskiA', true)
    const b = await seat(room, token('eskib'), 'EskiB', false)
    b.send({ type: 'resign' })
    await a.until(() => a.latest?.game?.winner)
    const after = await (await fetch(`${BASE}/api/profile?token=${token('eskia')}`)).json() as { wins: number; rating: number; recent: unknown[] }
    expect(after.wins).toBe(2)
    expect(after.rating).toBeGreaterThan(before.rating)
    expect(after.recent).toHaveLength(1)
    a.close(); b.close()
  })

  it.runIf(PHASE === 'full')('çift bağlantı, kopma, yeniden bağlanma, maç sonu, rövanş ve profil', async () => {
    const room = code()
    const ta = token(`a${room}`)
    const tb = token(`b${room}`)
    const a1 = await seat(room, ta, 'Ayşe', true)
    const b = await seat(room, tb, 'Burak', false)
    await a1.until(() => a1.latest?.game)
    expect(a1.latest!.you).toBe('white')
    expect(b.latest!.you).toBe('black')
    expect(a1.latest!.ids.black).toMatch(/^[a-z2-9]{10}$/)
    expect(JSON.stringify(a1.latest)).not.toContain(tb)

    // Canlılık sinyali
    a1.send('ping')
    await a1.until(() => a1.inbox.some((m) => m.type === 'raw' && m.data === 'pong'))

    // Aynı oyuncu ikinci kez bağlanınca eski bağlantı kapanır
    const a2 = await seat(room, ta, 'Ayşe', false)
    expect(a2.latest!.you).toBe('white')
    await a1.until(() => a1.closed)
    expect(a1.inbox.some((m) => m.type === 'error' && m.fatal && m.reason === 'replaced')).toBe(true)

    // Rakip kopar, diğer taraf görür; aynı anahtarla dönünce aynı koltuğa oturur
    b.close()
    await a2.until(() => a2.latest?.online.black === false)
    const b2 = await seat(room, tb, 'Burak', false)
    expect(b2.latest!.you).toBe('black')
    await a2.until(() => a2.latest?.online.black === true)

    // Geçersiz hamle reddedilir, durum bozulmaz
    const snapshot = JSON.stringify(a2.latest!.game)
    b2.send({ type: 'move', move: { from: 0, to: 30, die: 6 } })
    await b2.until(() => b2.inbox.some((m) => m.type === 'error' && !m.fatal))
    expect(JSON.stringify(a2.latest!.game)).toBe(snapshot)

    // El sonuna kadar oynanır
    const winner = await playOut({ white: a2, black: b2 })
    await b2.until(() => b2.latest?.game?.winner)
    const scores = a2.latest!.score
    expect(scores[winner]).toBeGreaterThan(0)

    // Rövanş: iki onayla yeni el
    a2.send({ type: 'rematch' })
    await b2.until(() => b2.latest?.rematch.includes('white'))
    b2.send({ type: 'rematch' })
    await a2.until(() => a2.latest?.game && !a2.latest.game.winner)
    expect(a2.latest!.score).toEqual(scores)

    // Profil ve herkese açık profil
    const winToken = winner === 'white' ? ta : tb
    const mine = await (await fetch(`${BASE}/api/profile?token=${winToken}`)).json() as { wins: number; recent: { mode: string; won: boolean }[]; id: string }
    expect(mine.wins).toBe(1)
    expect(mine.recent[0]).toMatchObject({ won: true, mode: 'friend' })
    const pub = await (await fetch(`${BASE}/api/tavla/oyuncu?id=${mine.id}`)).json() as Record<string, unknown>
    expect(pub.wins).toBe(1)
    expect(pub.token).toBeUndefined()
    expect(pub.recent).toBeUndefined()
    const board = await (await fetch(`${BASE}/api/leaderboard`)).json() as Record<string, unknown>[]
    expect(board.every((r) => r.token === undefined && r.recent === undefined)).toBe(true)

    const live = await (await fetch(`${BASE}/api/tavla/canli`)).json() as { players: number; tables: number; waiting: number }
    expect(live.players).toBeGreaterThanOrEqual(2)
    expect(typeof live.waiting).toBe('number')
    a2.close(); b2.close()
  }, 120_000)

  it.runIf(PHASE === 'full')('rastgele rakip: aynı oyuncunun ikinci sekmesi kendisiyle eşleşmez, iki farklı oyuncu eşleşir', async () => {
    const t = token(`q${code()}`)
    const q1 = new Client(`/ws/quick?name=Q1&token=${t}`)
    await q1.open()
    const q2 = new Client(`/ws/quick?name=Q1&token=${t}`)
    await q2.open()
    // İlk sekmeye "başka pencerede aranıyor" bildirilir ve sunucu onu kuyruktan çıkarır.
    await q1.until(() => q1.inbox.some((m) => m.type === 'error'))
    expect(q2.inbox.some((m) => (m as { type: string }).type === 'paired')).toBe(false)
    const other = new Client(`/ws/quick?name=Q2&token=${token(`r${code()}`)}`)
    await other.open()
    const pairedCode = await q2.until(() => (q2.inbox.find((m) => (m as { type: string }).type === 'paired') as { code?: string } | undefined)?.code)
    const otherCode = await other.until(() => (other.inbox.find((m) => (m as { type: string }).type === 'paired') as { code?: string } | undefined)?.code)
    expect(pairedCode).toBe(otherCode)
    // Rastgele eşleşmeden açılan masada biten el "Rastgele rakip" olarak kaydedilir
    const x = await seat(pairedCode, t, 'Q1', false)
    const y = await seat(pairedCode, token('rr'), 'Q2', false)
    await x.until(() => x.latest?.game)
    y.send({ type: 'resign' })
    await x.until(() => x.latest?.game?.winner)
    const p = await (await fetch(`${BASE}/api/profile?token=${t}`)).json() as { recent: { mode: string }[] }
    expect(p.recent[0].mode).toBe('quick')
    for (const c of [q2, other, x, y]) c.close()
  }, 60_000)
})

run('yük denemesi (yerel Worker)', () => {
  it.runIf(PHASE === 'load')('aynı anda 40 masa (80 oyuncu) eli sonuna kadar oynar', async () => {
    const tables = Number(process.env.E2E_TABLES ?? 40)
    const started = Date.now()
    const results = await Promise.allSettled(Array.from({ length: tables }, async (_, i) => {
      const room = code()
      const a = await seat(room, token(`la${i}${room}`), `A${i}`, true)
      const b = await seat(room, token(`lb${i}${room}`), `B${i}`, false)
      await a.until(() => a.latest?.game)
      const winner = await playOut({ white: a, black: b })
      a.close(); b.close()
      return winner
    }))
    const failed = results.filter((r) => r.status === 'rejected')
    console.log(`yük: ${tables} masa, ${failed.length} hata, ${Date.now() - started} ms`)
    expect(failed).toHaveLength(0)
  }, 300_000)
})
