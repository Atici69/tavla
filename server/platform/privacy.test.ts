import { describe, expect, it } from 'vitest'
import { memoryD1 } from '../../test/d1-sqlite'
import { createSession, guestFor, profileOf, recordMatch } from './players'
import { acceptFriend, block, notificationsOf, report, requestFriend } from './social'
import { claimQuest, createTournament, joinTournament } from './competition'
import { exportPlayerData, forgetPlayer } from './privacy'
import { tavlaMatch } from './tavla'
import { platformFetch } from './routes'

const NOW = Date.parse('2026-12-27T10:00:00Z')
const tavlaToken = () => `tv-${crypto.randomUUID()}`

describe('Tavla ortak maç geçmişinde', () => {
  it('Tavla eli iki oyuncunun ortak profiline yazılır, aynı el ikinci kez yazılmaz', async () => {
    const db = memoryD1()
    const w = tavlaToken(), l = tavlaToken()
    const meta = { kind: 'gammon' as const, mode: 'friend' as const, at: NOW }
    await tavlaMatch(db, 'ABC234', { winner: { token: w, name: 'Ali' }, loser: { token: l, name: 'Ayşe' }, points: 2 }, meta)
    await tavlaMatch(db, 'ABC234', { winner: { token: w, name: 'Ali' }, loser: { token: l, name: 'Ayşe' }, points: 2 }, meta)
    const ali = await guestFor(db, '', w)
    const view = await profileOf(db, ali.id)
    expect(view?.games).toEqual([{ game: 'tavla', played: 1, wins: 1 }])
    expect(view?.recent[0]).toMatchObject({ game: 'tavla', outcome: 'win', score: 2 })
    expect(view?.badges.map((b) => b.badge)).toContain('tavla-ilk-galibiyet')
  })
})

describe('Tavla arkadaşını ortak hesaba ekleme', () => {
  it('herkese açık Tavla kimliğiyle ortak arkadaş isteği gider; anahtar tarayıcıya hiç verilmez', async () => {
    const db = memoryD1()
    const me = await guestFor(db, crypto.randomUUID(), tavlaToken(), 'Ben', NOW)
    const friendToken = tavlaToken()
    const env = { DB: db, PROFILES: { idFromName: () => ({}) as DurableObjectId, get: () => ({ tokenOfPublicId: async (id: string) => (id === 'abcdefgh23' ? friendToken : null) }) } }
    const cookie = `oyuncu=${await createSession(db, me.id, NOW)}`
    const call = (id: string) => platformFetch(new Request('https://x.test/api/platform/arkadaslar/tavla', { method: 'POST', headers: { Cookie: cookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) }), env as never)
    const ok = await call('abcdefgh23')
    expect(ok?.status).toBe(200)
    const text = await ok!.text()
    expect(text).not.toContain(friendToken)
    const other = await guestFor(db, '', friendToken)
    expect((await notificationsOf(db, other.id)).some((n) => n.kind === 'arkadas-istegi')).toBe(true)
    expect((await call('zzzzzzzzzz'))?.status).toBe(400)
  })
})

describe('KVKK: verilerimi indir ve sil', () => {
  it('dışa aktarım oyuncunun bütün verisini verir, anahtarları vermez; silme her şeyi kaldırır', async () => {
    const db = memoryD1()
    const players = [] as Awaited<ReturnType<typeof guestFor>>[]
    for (let i = 0; i < 8; i += 1) players.push(await guestFor(db, crypto.randomUUID(), tavlaToken(), `Oyuncu${i}`, NOW))
    const [me, friend] = players
    await requestFriend(db, me.id, friend.id, NOW); await acceptFriend(db, friend.id, me.id, NOW)
    await block(db, me.id, players[2].id, NOW)
    await report(db, me.id, players[3].id, 'kufur', 'okey:ABCDEF', 'kötü söz', NOW)
    await recordMatch(db, { id: 'm1', game: 'domino', code: 'X', seats: [{ okeyToken: me.okey_token!, seat: 0, outcome: 'win', score: 1 }, { okeyToken: friend.okey_token!, seat: 1, outcome: 'loss', score: 0 }] }, NOW)
    await claimQuest(db, me.id, 'galibiyet', NOW)
    const tid = await createTournament(db, me, 'dorttas', 8, 'Silme Kupası', NOW)
    for (const p of players.slice(1)) await joinTournament(db, p, tid, NOW)

    const data = await exportPlayerData(db, me)
    expect(JSON.stringify(data)).not.toContain(me.okey_token!)
    expect(data.istatistik).toHaveLength(1)
    expect(data.arkadasliklar).toHaveLength(1)
    expect(data.sikayetlerin).toHaveLength(1)
    expect(data.gorevler).toHaveLength(1)
    expect(data.turnuvalar).toHaveLength(1)

    const calls: string[] = []
    await forgetPlayer({
      DB: db,
      OKEY_PROFILES: { idFromName: () => ({}) as DurableObjectId, get: () => ({ fetch: async (url: string, init?: RequestInit) => { calls.push(`okey ${url} ${init?.body}`); return new Response('{}') } }) },
      PROFILES: { idFromName: () => ({}) as DurableObjectId, get: () => ({ forget: async (t: string) => { calls.push(`tavla ${t}`) } }) },
    }, me)
    expect(calls).toEqual([`okey https://profiles/internal/sil {"token":"${me.okey_token}"}`, `tavla ${me.tavla_token}`])
    expect(await profileOf(db, me.id)).toBeNull()
    const left = async (sql: string, ...args: unknown[]) => (await db.prepare(sql).bind(...args).first<{ n: number }>())?.n
    expect(await left('SELECT COUNT(*) AS n FROM friendships WHERE a = ? OR b = ?', me.id, me.id)).toBe(0)
    expect(await left('SELECT COUNT(*) AS n FROM match_players WHERE player_id = ?', me.id)).toBe(0)
    expect(await left('SELECT COUNT(*) AS n FROM reports WHERE reporter = ?', me.id)).toBe(0)
    expect(await left('SELECT COUNT(*) AS n FROM sessions WHERE player_id = ?', me.id)).toBe(0)
    // Başlamış turnuvada tablo bozulmaz, ad gizlenir.
    const row = await db.prepare('SELECT name FROM tournament_players WHERE player_id = ?').bind(me.id).first<{ name: string }>()
    expect(row?.name).toBe('Silinmiş oyuncu')
    // Arkadaşın profili ve maçı durur.
    expect((await profileOf(db, friend.id))?.games).toHaveLength(1)
  })

  it('silme isteği onay ve oturum ister', async () => {
    const db = memoryD1()
    const me = await guestFor(db, crypto.randomUUID(), '', 'Ben', NOW)
    const cookie = `oyuncu=${await createSession(db, me.id, NOW)}`
    const del = (body: object, withCookie = true) => platformFetch(new Request('https://x.test/api/platform/ben/sil', { method: 'POST', headers: withCookie ? { Cookie: cookie } : {}, body: JSON.stringify(body) }), { DB: db } as never)
    expect((await del({ onay: 'SIL' }, false))?.status).toBe(401)
    expect((await del({}))?.status).toBe(400)
    const ok = await del({ onay: 'SIL' })
    expect(ok?.status).toBe(200)
    expect(ok?.headers.get('Set-Cookie')).toContain('Max-Age=0')
    expect(await profileOf(db, me.id)).toBeNull()
  })
})

describe('Tavla rakibinin ortak kimliği', () => {
  it('herkese açık Tavla kimliği ortak oyuncu kimliğine çevrilir; anahtar verilmez', async () => {
    const db = memoryD1()
    const token = tavlaToken()
    const env = { DB: db, PROFILES: { idFromName: () => ({}) as DurableObjectId, get: () => ({ tokenOfPublicId: async (id: string) => (id === 'abcdefgh23' ? token : null) }) } }
    const get = (id: string) => platformFetch(new Request(`https://x.test/api/platform/tavla-oyuncu?id=${id}`), env as never)
    const ok = await get('abcdefgh23')
    const text = await ok!.text()
    expect(ok!.status).toBe(200)
    expect(text).not.toContain(token)
    expect(JSON.parse(text).id).toBe((await guestFor(db, '', token)).id)
    expect((await get('bilinmeyen'))!.status).toBe(404)
  })
})
