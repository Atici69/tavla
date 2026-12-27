import { describe, expect, it } from 'vitest'
import { memoryD1 } from '../test/d1-sqlite'
import { createSession, guestFor } from './platform/players'
import { puzzlesFetch, streakFrom, today, wordOf } from './puzzles'
import { daily } from '../src/puzzles/sudoku'

const NOW = Date.parse('2026-12-27T10:00:00Z')
const DAY = 86_400_000

async function setup() {
  const db = memoryD1()
  const player = await guestFor(db, crypto.randomUUID(), '', 'Ali', NOW)
  const cookie = `oyuncu=${await createSession(db, player.id, NOW)}`
  const call = (path: string, body?: unknown, now = NOW) => puzzlesFetch(new Request(`https://x.test/api/bulmaca/${path}`, {
    method: body ? 'POST' : 'GET', headers: { Cookie: cookie, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined,
  }), { DB: db }, now).then(async (r) => ({ status: r!.status, data: await r!.json() as Record<string, unknown> }))
  return { db, call }
}

describe('günlük bulmacalar', () => {
  it('seri bugünden ya da dünden geriye sayılır', () => {
    expect(streakFrom(['2026-12-27', '2026-12-26', '2026-12-25', '2026-12-23'], '2026-12-27')).toBe(3)
    expect(streakFrom(['2026-12-26', '2026-12-25'], '2026-12-27')).toBe(2)
    expect(streakFrom(['2026-12-24'], '2026-12-27')).toBe(0)
    expect(today(Date.parse('2026-12-27T22:30:00Z'))).toBe('2026-12-28')
  })

  it('sudoku: yanlış çözüm reddedilir, doğrusu bir kez kaydedilir ve seri artar', async () => {
    const { call } = await setup()
    const gun = await call('gun')
    expect((gun.data.sudoku as Record<string, number[]>).orta).toEqual(daily('2026-12-27', 'orta').puzzle)
    const { solution } = daily('2026-12-27', 'orta')
    const wrong = [...solution]; [wrong[0], wrong[9]] = [wrong[9], wrong[0]]
    expect((await call('sudoku', { level: 'orta', answer: wrong, seconds: 300 })).status).toBe(400)
    const ok = await call('sudoku', { level: 'orta', answer: solution, seconds: 300 })
    expect(ok.data).toMatchObject({ ok: true, streak: 1 })
    expect((await call('sudoku', { level: 'orta', answer: solution, seconds: 10 })).data.streak).toBe(1)
    const next = daily('2026-12-28', 'kolay').solution
    expect((await call('sudoku', { level: 'kolay', answer: next, seconds: 200 }, NOW + DAY)).data.streak).toBe(2)
    const after = await call('gun', undefined, NOW + DAY)
    expect(after.data.streak).toMatchObject({ sudoku: 2, done: ['sudoku:2026-12-28:kolay'] })
  })

  it('kelime: cevap gizli kalır, tahmin sunucuda puanlanır, yarım oyun kaydedilmez', async () => {
    const { call } = await setup()
    const answer = wordOf('2026-12-27')
    const gun = await call('gun')
    expect(JSON.stringify(gun.data)).not.toContain(answer)
    expect((await call('kelime/tahmin', { guess: answer })).data.score).toEqual([2, 2, 2, 2, 2])
    expect((await call('kelime/tahmin', { guess: 'ab' })).status).toBe(400)
    expect((await call('kelime/bitir', { guesses: ['KALEM'] })).status).toBe(answer === 'KALEM' ? 200 : 400)
    const done = await call('kelime/bitir', { guesses: ['KALEM', answer] })
    expect(done.data).toMatchObject({ won: true, answer, streak: 1 })
  })

  it('oturumsuz sonuç kaydedilmez', async () => {
    const db = memoryD1()
    const r = await puzzlesFetch(new Request('https://x.test/api/bulmaca/sudoku', { method: 'POST', body: '{}' }), { DB: db }, NOW)
    expect(r!.status).toBe(401)
  })
})
