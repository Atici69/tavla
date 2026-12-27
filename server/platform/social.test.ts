import { describe, expect, it } from 'vitest'
import { memoryD1 } from '../../test/d1-sqlite'
import { guestFor } from './players'
import {
  acceptFriend, acceptInvite, block, closeReport, friendsOf, inviteCodeOf, inviteToTable, markSeen, notificationsOf, removeFriend, report, reportsFor, requestFriend, SocialError,
} from './social'
import { shardOf, PRESENCE_SHARDS } from './presence'

const token = (n: number) => `aaaaaaaa-bbbb-cccc-dddd-${String(n).padStart(12, '0')}`
async function setup() {
  const db = memoryD1()
  const ali = await guestFor(db, token(1), '', 'Ali')
  const ece = await guestFor(db, token(2), '', 'Ece')
  const can = await guestFor(db, token(3), '', 'Can')
  return { db, ali: ali.id, ece: ece.id, can: can.id }
}

describe('arkadaşlık', () => {
  it('istek bildirim olarak gider, kabul edilince ikisi de arkadaş görür', async () => {
    const { db, ali, ece } = await setup()
    expect(await requestFriend(db, ali, ece)).toBe('bekliyor')
    expect((await friendsOf(db, ece))[0]).toMatchObject({ id: ali, status: 'bekliyor', incoming: true })
    expect((await friendsOf(db, ali))[0]).toMatchObject({ id: ece, status: 'bekliyor', incoming: false })
    expect((await notificationsOf(db, ece))[0]).toMatchObject({ kind: 'arkadas-istegi', data: { from: ali, name: 'Ali' }, seen: false })
    await expect(acceptFriend(db, ali, ece)).rejects.toThrow(SocialError) // isteği gönderen kabul edemez
    expect(await acceptFriend(db, ece, ali)).toBe('arkadas')
    expect((await friendsOf(db, ali))[0].status).toBe('arkadas')
    expect((await notificationsOf(db, ali))[0].kind).toBe('arkadas-kabul')
  })

  it('karşılıklı istek doğrudan arkadaşlık olur; silinince ikisinden de kalkar', async () => {
    const { db, ali, ece } = await setup()
    await requestFriend(db, ali, ece)
    expect(await requestFriend(db, ece, ali)).toBe('arkadas')
    await removeFriend(db, ece, ali)
    expect(await friendsOf(db, ali)).toEqual([])
  })

  it('davet bağlantısı arkadaşlığı doğrudan kurar; yanlış kod ve kendi kodu reddedilir', async () => {
    const { db, ali, ece } = await setup()
    const code = await inviteCodeOf(db, ali)
    expect(code).toMatch(/^[A-Z2-9]{8}$/)
    expect(await inviteCodeOf(db, ali)).toBe(code)
    await expect(acceptInvite(db, ali, code)).rejects.toThrow('Kendi')
    await expect(acceptInvite(db, ece, 'AAAAAAAA')).rejects.toThrow('geçersiz')
    expect(await acceptInvite(db, ece, code)).toEqual({ friend: ali, name: 'Ali' })
    expect((await friendsOf(db, ece))[0]).toMatchObject({ id: ali, status: 'arkadas' })
  })

  it('masaya yalnızca arkadaş çağrılır, oyun ve kod doğrulanır', async () => {
    const { db, ali, ece, can } = await setup()
    await requestFriend(db, ali, ece); await acceptFriend(db, ece, ali)
    await inviteToTable(db, ali, ece, 'okey', 'OKAC22')
    expect((await notificationsOf(db, ece))[0]).toMatchObject({ kind: 'masa-daveti', data: { game: 'okey', code: 'OKAC22' } })
    await expect(inviteToTable(db, ali, can, 'okey', 'OKAC22')).rejects.toThrow('arkadaşlarını')
    await expect(inviteToTable(db, ali, ece, 'poker', 'OKAC22')).rejects.toThrow('oyun')
    await expect(inviteToTable(db, ali, ece, 'okey', '<x>')).rejects.toThrow('kodu')
  })

  it('bildirimler görüldü olarak işaretlenir', async () => {
    const { db, ali, ece } = await setup()
    await requestFriend(db, ali, ece)
    await markSeen(db, ece)
    expect((await notificationsOf(db, ece)).every((n) => n.seen)).toBe(true)
  })
})

describe('engelleme ve şikâyet', () => {
  it('engellenen oyuncu istek gönderemez, varsa arkadaşlık kalkar', async () => {
    const { db, ali, ece } = await setup()
    await requestFriend(db, ali, ece); await acceptFriend(db, ece, ali)
    await block(db, ece, ali)
    expect(await friendsOf(db, ali)).toEqual([])
    await expect(requestFriend(db, ali, ece)).rejects.toThrow('gönderilemiyor')
    await expect(acceptInvite(db, ali, await inviteCodeOf(db, ece))).rejects.toThrow('kullanılamıyor')
  })

  it('şikâyet kuyruğa düşer, günde 3 ile sınırlı, kapatılınca kapalı listede', async () => {
    const { db, ali, ece } = await setup()
    await report(db, ali, ece, 'kufur', 'okey:OKAC22', 'kötü söz')
    await report(db, ali, ece, 'kufur', 'okey:OKAC22', 'yine')
    await report(db, ali, ece, 'spam', 'okey:OKAC22', 'yine')
    await expect(report(db, ali, ece, 'spam', 'okey:OKAC22', '4')).rejects.toThrow('bugün')
    await expect(report(db, ali, ece, 'yok-boyle', '', '')).rejects.toThrow('neden')
    const open = await reportsFor(db)
    expect(open).toHaveLength(3)
    expect(open[0]).toMatchObject({ reporterName: 'Ali', targetName: 'Ece', targetReports: 3 })
    await closeReport(db, open[0].id)
    expect(await reportsFor(db)).toHaveLength(2)
    expect(await reportsFor(db, 'kapali')).toHaveLength(1)
  })
})

describe('çevrimiçi durum parçaları', () => {
  it('aynı oyuncu hep aynı parçaya düşer, parçalar dengeli dağılır', () => {
    expect(shardOf('p_0123456789abcdef0123')).toBe(shardOf('p_0123456789abcdef0123'))
    const counts = new Array(PRESENCE_SHARDS).fill(0)
    for (let i = 0; i < 800; i += 1) counts[shardOf(`p_${i.toString(16).padStart(20, '0')}`)] += 1
    expect(Math.min(...counts)).toBeGreaterThan(50)
  })
})
