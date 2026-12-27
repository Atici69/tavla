import { describe, expect, it } from 'vitest'
import { memoryD1 } from '../../test/d1-sqlite'
import { guestFor, recordMatch } from './players'
import { claimQuest, createTournament, joinTournament, league, leaveTournament, levelInfo, markJoined, questsOf, reportTournament, tournamentTable, viewTournament, NO_SHOW_MS } from './competition'
import { levelOf, nextSlot, periodStart, roundName } from '../../src/site/competition'
import { notificationsOf } from './social'

const NOW = Date.parse('2026-12-27T10:00:00Z') // Pazar, İstanbul 13:00

async function players(db: D1Database, n: number) {
  const out: { id: string; name: string; token: string }[] = []
  for (let i = 0; i < n; i += 1) { const token = crypto.randomUUID(); out.push({ ...(await guestFor(db, token, '', `Oyuncu${i}`, NOW)), token }) }
  return out
}
const win = (db: D1Database, id: string, game: string, a: { token: string }, b: { token: string }, at = NOW) => recordMatch(db, { id, game: game as 'domino', code: 'ABCDEF', seats: [
  { okeyToken: a.token, seat: 0, outcome: 'win', score: 1 }, { okeyToken: b.token, seat: 1, outcome: 'loss', score: 0 },
] }, at)

describe('dönem ve seviye hesapları', () => {
  it('hafta pazartesi, ay 1\'i İstanbul saatine göre başlar', () => {
    expect(new Date(periodStart('gun', NOW)).toISOString()).toBe('2026-12-26T21:00:00.000Z')
    expect(new Date(periodStart('hafta', NOW)).toISOString()).toBe('2026-12-20T21:00:00.000Z')
    expect(new Date(periodStart('ay', NOW)).toISOString()).toBe('2026-11-30T21:00:00.000Z')
  })
  it('tablo ilerlemesi ve seviyeler', () => {
    expect(nextSlot(0, 5)).toEqual({ round: 1, slot: 2, side: 'b' })
    expect(roundName(2, 8)).toBe('Final')
    expect(roundName(0, 16)).toBe('Son 16')
    expect(levelOf(0)).toBe(1); expect(levelOf(50)).toBe(2); expect(levelOf(199)).toBe(2); expect(levelOf(200)).toBe(3)
  })
})

describe('lig', () => {
  it('galibiyet 3 puan; dönem dışı maç sayılmaz; oyuna göre süzülür', async () => {
    const db = memoryD1()
    const [a, b] = await players(db, 2)
    await win(db, 'm1', 'domino', a, b)
    await win(db, 'm2', 'satranc', b, a)
    await win(db, 'm3', 'domino', b, a, NOW - 10 * 86_400_000)
    const week = await league(db, 'domino', 'hafta', NOW)
    expect(week.map((r) => [r.name, r.points])).toEqual([['Oyuncu0', 3], ['Oyuncu1', 0]])
    const all = await league(db, 'hepsi', 'ay', NOW)
    expect(all.map((r) => [r.name, r.points])).toEqual([['Oyuncu1', 6], ['Oyuncu0', 3]]) // 10 gün önceki maç da aralıkta
    expect(all).toHaveLength(2)
  })
})

describe('görevler', () => {
  it('biten görevin ödülü bir kez alınır, bitmeyen alınamaz, seviye artar', async () => {
    const db = memoryD1()
    const [a, b] = await players(db, 2)
    await expect(claimQuest(db, a.id, 'galibiyet', NOW)).rejects.toThrow('bitmedi')
    await win(db, 'm1', 'domino', a, b)
    const q = await questsOf(db, a.id, NOW)
    expect(q.find((x) => x.id === 'galibiyet')).toMatchObject({ progress: 1, claimed: false })
    const before = (await levelInfo(db, a.id)).xp
    const after = await claimQuest(db, a.id, 'galibiyet', NOW)
    expect(after.xp).toBe(before + 50)
    await expect(claimQuest(db, a.id, 'galibiyet', NOW)).rejects.toThrow('zaten')
    // Ertesi gün aynı görev yeniden açılır.
    expect((await questsOf(db, a.id, NOW + 86_400_000)).find((x) => x.id === 'galibiyet')?.claimed).toBe(false)
  })
})

describe('turnuva', () => {
  it('8 kişi dolunca başlar, kazananlar ilerler, şampiyon rozet alır', async () => {
    const db = memoryD1()
    const list = await players(db, 8)
    const tid = await createTournament(db, list[0], 'dorttas', 8, 'Pazar Kupası', NOW)
    await expect(createTournament(db, list[0], 'okey', 8, 'Olmaz', NOW)).rejects.toThrow()
    await expect(createTournament(db, list[0], 'dorttas', 12, 'Olmaz', NOW)).rejects.toThrow()
    for (const p of list.slice(1)) await joinTournament(db, p, tid, NOW)
    await expect(joinTournament(db, (await players(db, 1))[0], tid, NOW)).rejects.toThrow('kapandı')
    let view = await viewTournament(db, tid, NOW)
    expect(view.status).toBe('oynaniyor')
    expect(view.matches).toHaveLength(4)
    expect((await notificationsOf(db, list[3].id)).some((n) => n.kind === 'turnuva-mac')).toBe(true)
    // Masa yalnızca iki oyuncuya açılır.
    const first = view.matches[0]
    expect(await tournamentTable(db, 'dorttas', first.code!)).toEqual({ tid, seats: [first.a, first.b] })
    expect(await tournamentTable(db, 'satranc', first.code!)).toBeNull()
    // Her turda ilk oyuncu kazansın.
    for (let round = 0; round < 3; round += 1) {
      view = await viewTournament(db, tid, NOW)
      for (const m of view.matches.filter((x) => x.round === round)) {
        await reportTournament(db, m.code!, 'p_yabanci000000000000', NOW) // maçın oyuncusu olmayan kazanamaz
        await reportTournament(db, m.code!, m.a!, NOW)
        await reportTournament(db, m.code!, m.b!, NOW) // ikinci bildirim değiştirmez
      }
    }
    view = await viewTournament(db, tid, NOW)
    expect(view.status).toBe('bitti')
    expect(view.matches).toHaveLength(7)
    const champion = view.matches.find((m) => m.round === 2)!.a
    expect(view.winner).toBe(champion)
    const badge = await db.prepare('SELECT badge FROM badges WHERE player_id = ? AND badge = ?').bind(champion, 'dorttas-turnuva-sampiyonu').first()
    expect(badge).toBeTruthy()
  })

  it('gelmeyen oyuncu hükmen elenir; kayıtta ayrılmak mümkün, başladıktan sonra değil', async () => {
    const db = memoryD1()
    const list = await players(db, 8)
    const tid = await createTournament(db, list[0], 'reversi', 8, 'Hızlı Kupa', NOW)
    await joinTournament(db, list[1], tid, NOW)
    await leaveTournament(db, list[1].id, tid)
    for (const p of list.slice(1)) await joinTournament(db, p, tid, NOW)
    await expect(leaveTournament(db, list[2].id, tid)).rejects.toThrow('başladı')
    const view = await viewTournament(db, tid, NOW)
    const [m0, m1, m2] = view.matches
    await markJoined(db, m0.code!, m0.b!) // yalnızca b geldi
    await markJoined(db, m1.code!, m1.a!); await markJoined(db, m1.code!, m1.b!) // ikisi de geldi, oyun sürüyor
    const later = await viewTournament(db, tid, NOW + NO_SHOW_MS + 1000)
    const byRound = (slot: number) => later.matches.find((m) => m.round === 0 && m.slot === slot)!
    expect(byRound(0)).toMatchObject({ winner: m0.b, how: 'hukmen' })
    expect(byRound(1).winner).toBeNull()
    expect(byRound(2)).toMatchObject({ winner: m2.a, how: 'hukmen' }) // kimse gelmedi: üstteki geçer
  })
})
