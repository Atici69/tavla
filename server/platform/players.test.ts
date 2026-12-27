import { describe, expect, it } from 'vitest'
import { memoryD1 } from '../../test/d1-sqlite'
import { badgesFor, createSession, endSession, guestFor, linkProvider, playerFromSession, profileOf, purgeSessions, recordMatch } from './players'

const OKEY = 'aaaaaaaa-bbbb-cccc-dddd-000000000001'
const TAVLA = 'tavla-anahtari-0000000000000001'

describe('ortak oyuncu kaydı', () => {
  it('tarayıcının eski anahtarlarıyla misafir açılır, ikinci girişte aynı oyuncu döner', async () => {
    const db = memoryD1()
    const a = await guestFor(db, OKEY, TAVLA)
    const b = await guestFor(db, OKEY, '')
    expect(b.id).toBe(a.id)
    expect(a.okey_token).toBe(OKEY)
    expect(a.tavla_token).toBe(TAVLA)
  })

  it('başka oyuncuya ait tavla anahtarı ikinci oyuncuya bağlanmaz', async () => {
    const db = memoryD1()
    const first = await guestFor(db, OKEY, TAVLA)
    const second = await guestFor(db, 'aaaaaaaa-bbbb-cccc-dddd-000000000002', '')
    const again = await guestFor(db, 'aaaaaaaa-bbbb-cccc-dddd-000000000002', TAVLA)
    expect(again.id).toBe(second.id) // okey anahtarı ikinci oyuncunun
    expect(again.tavla_token).not.toBe(TAVLA) // ilk oyuncunun tavla anahtarı ona bağlanmadı
    expect(first.tavla_token).toBe(TAVLA)
  })

  it('oturum açılır, okunur, kapatılır; süresi geçen oturum silinir', async () => {
    const db = memoryD1()
    const p = await guestFor(db, OKEY, TAVLA)
    const raw = await createSession(db, p.id, 1000)
    expect((await playerFromSession(db, raw, 2000))?.id).toBe(p.id)
    expect(await playerFromSession(db, 'yanlis', 2000)).toBeNull()
    const saved = await db.prepare('SELECT id FROM sessions').first<{ id: string }>()
    expect(saved?.id).not.toBe(raw) // veritabanında yalnızca özeti durur
    await endSession(db, raw)
    expect(await playerFromSession(db, raw, 2000)).toBeNull()
    const old = await createSession(db, p.id, 0)
    await purgeSessions(db, 61 * 86_400_000)
    expect(await playerFromSession(db, old, 1)).toBeNull()
  })

  it('Google girişi çiplerin bağlı olduğu misafire bağlanır; tekrar girişte aynı oyuncu', async () => {
    const db = memoryD1()
    const guest = await guestFor(db, OKEY, TAVLA)
    const linked = await linkProvider(db, 'google', 'sub-1', 'Yakup', '', null, { okey: OKEY, tavla: TAVLA })
    expect(linked.id).toBe(guest.id)
    expect(linked.name).toBe('Yakup')
    const again = await linkProvider(db, 'google', 'sub-1', 'Yakup', '', null, {})
    expect(again.id).toBe(guest.id)
  })

  it('bağlı hesabı olan misafire ikinci bir Google hesabı bağlanmaz, yeni oyuncu açılır', async () => {
    const db = memoryD1()
    const guest = await guestFor(db, OKEY, TAVLA)
    await linkProvider(db, 'google', 'sub-1', 'Yakup', '', guest, {})
    const other = await linkProvider(db, 'google', 'sub-2', 'Deniz', '', guest, { okey: OKEY })
    expect(other.id).not.toBe(guest.id)
    expect(other.okey_token).not.toBe(OKEY)
  })
})

describe('maç geçmişi ve rozetler', () => {
  it('eli yazar, istatistiği ve rozeti işler; aynı el ikinci kez yazılmaz', async () => {
    const db = memoryD1()
    const guest = await guestFor(db, OKEY, TAVLA)
    const match = { id: 'okey:OKAC22:1:1', game: 'okey' as const, code: 'OKAC22', seats: [
      { okeyToken: OKEY, seat: 0, outcome: 'win' as const, score: 0 },
      { okeyToken: 'aaaaaaaa-bbbb-cccc-dddd-000000000002', seat: 1, outcome: 'loss' as const, score: 12, name: 'Deniz' },
    ] }
    await recordMatch(db, match, 5000)
    await recordMatch(db, match, 6000)
    const view = await profileOf(db, guest.id)
    expect(view?.games).toEqual([{ game: 'okey', played: 1, wins: 1 }])
    expect(view?.recent).toEqual([{ id: 'okey:OKAC22:1:1', game: 'okey', outcome: 'win', score: 0, at: 5000 }])
    expect(view?.badges.map((b) => b.badge)).toEqual(['okey-ilk-galibiyet'])
    // Ana sayfaya hiç uğramamış rakip de misafir olarak kaydedildi.
    const rival = await guestFor(db, 'aaaaaaaa-bbbb-cccc-dddd-000000000002', '')
    expect(rival.name).toBe('Deniz')
    expect((await profileOf(db, rival.id))?.games).toEqual([{ game: 'okey', played: 1, wins: 0 }])
  })

  it('profil oyun anahtarlarını içermez', async () => {
    const db = memoryD1()
    const guest = await guestFor(db, OKEY, TAVLA)
    expect(JSON.stringify(await profileOf(db, guest.id))).not.toContain(OKEY)
  })

  it('rozet eşikleri', () => {
    expect(badgesFor('tavla', 0, 0)).toEqual([])
    expect(badgesFor('101', 60, 12)).toEqual(['101-ilk-galibiyet', '101-10-galibiyet', '101-50-el'])
  })
})

describe('masa bileti', () => {
  it('bilet bir kez ve 60 saniye içinde kullanılır', async () => {
    const { issueTicket, redeemTicket } = await import('./players')
    const db = memoryD1()
    const p = await guestFor(db, OKEY, TAVLA)
    const raw = await issueTicket(db, p.id, 1000)
    expect((await redeemTicket(db, raw, 2000))?.okey_token).toBe(OKEY)
    expect(await redeemTicket(db, raw, 2000)).toBeNull()
    const late = await issueTicket(db, p.id, 1000)
    expect(await redeemTicket(db, late, 1000 + 61_000)).toBeNull()
    expect(await redeemTicket(db, 'yanlis', 2000)).toBeNull()
  })
})
