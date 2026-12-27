import { describe, expect, it } from 'vitest'
import { memoryD1 } from '../test/d1-sqlite'
import { guestFor, recordMatch } from './platform/players'
import { report } from './platform/social'
import {
  cleanLabel, cleanMessage, databasePart, istanbulDay, lastDays, monitorPublicFetch, monitorSnapshot, recordError, recordTraffic, summarize, tableRows,
} from './monitor'

const NOW = Date.parse('2026-12-27T20:00:00Z') // İstanbul 23:00
const token = (n: number) => `aaaaaaaa-bbbb-cccc-dddd-${String(n).padStart(12, '0')}`

describe('canlı izleme: masalar', () => {
  const names = { salonOf: (game: string, code: string) => (code === 'OKAC22' ? 'Acemi Salonu' : null), gameName: (game: string) => (game === 'domino' ? 'Domino' : game) }

  it('okey ve yeni oyunlarda boş koltuk Bilgisayar sayılır, tavlada sayılmaz', () => {
    const rows = tableRows(
      [
        { game: 'okey', code: 'OKAC22', players: ['Ali'], seats: 4, playing: true, at: NOW },
        { game: 'tavla', code: 'TVKH22', players: ['Ayşe'], seats: 2, playing: false, at: NOW },
      ],
      [{ game: 'domino', code: 'DOMN22', players: ['Can', 'Ece'], seats: 4, playing: true, spectators: 3, at: NOW }],
      names,
    )
    expect(rows.map((r) => [r.name, r.players, r.bots, r.salon])).toEqual([
      ['Okey', 1, 3, 'Acemi Salonu'],
      ['Tavla', 1, 0, null],
      ['Domino', 2, 2, null],
    ])
    expect(summarize(rows, 2)).toEqual({ openTables: 3, playingTables: 2, realSeated: 4, botSeats: 5, spectators: 3, waiting: 2 })
  })

  it('oyun başlamamış masadaki boş koltuk Bilgisayar toplamına girmez', () => {
    const rows = tableRows([{ game: '101', code: 'YBAC22', players: ['Ali'], seats: 4, playing: false, at: NOW }], [], names)
    expect(summarize(rows, 0).botSeats).toBe(0)
  })
})

describe('canlı izleme: güvenli etiket ve hata metni', () => {
  it('kaynak adını kısaltır, zararlı karakterleri temizler', () => {
    expect(cleanLabel('Meta Ads <script>', 'x')).toBe('meta-ads-script')
    expect(cleanLabel('', 'dogrudan')).toBe('dogrudan')
    expect(cleanLabel('https://www.Instagram.com', 'x')).toBe('instagram.com')
  })

  it('hata metnindeki e-posta, anahtar ve uzun kimlikleri gizler', () => {
    const text = cleanMessage('ali@ornek.com /ws/x?token=abcdef1234567890abcd&a=1 id 0123456789abcdef0123')
    expect(text).not.toContain('ali@ornek.com')
    expect(text).not.toContain('abcdef1234567890abcd')
    expect(text).not.toContain('0123456789abcdef0123')
    expect(cleanMessage('x'.repeat(500)).length).toBeLessThanOrEqual(200)
  })
})

describe('canlı izleme: veritabanı', () => {
  it('trafik kaynakları gün ve kampanyaya göre toplanır, oran hesaplanabilir', async () => {
    const db = memoryD1()
    await recordTraffic(db, 'ziyaret', 'meta', 'aralik', NOW)
    await recordTraffic(db, 'ziyaret', 'meta', 'aralik', NOW)
    await recordTraffic(db, 'oyun', 'meta', 'aralik', NOW)
    await recordTraffic(db, 'ziyaret', '', '', NOW)
    const part = await databasePart(db, NOW)
    expect(part.traffic).toEqual([
      { source: 'meta', campaign: 'aralik', ziyaret: 2, oyun: 1 },
      { source: 'dogrudan', campaign: '', ziyaret: 1, oyun: 0 },
    ])
    const today = part.days[part.days.length - 1]
    expect(today).toMatchObject({ day: '2026-12-27', ziyaret: 3, oyun: 1 })
  })

  it('aynı hata tek satırda sayılır, eski hatalar listeye girmez', async () => {
    const db = memoryD1()
    await recordError(db, 'sunucu /api/x', new Error('boom').message, NOW - 1000)
    await recordError(db, 'sunucu /api/x', 'boom', NOW - 500)
    await recordError(db, 'tarayıcı /okey/', 'eski', NOW - 2 * 86_400_000)
    const part = await databasePart(db, NOW)
    expect(part.errors).toEqual([{ place: 'sunucu /api/x', message: 'boom', n: 2, last: NOW - 500 }])
    expect(part.errorsToday).toBe(2)
  })

  it('bugünkü yeni oyuncu, biten el ve açık şikâyet sayılır', async () => {
    const db = memoryD1()
    const a = await guestFor(db, token(1), '', 'Ali', NOW - 60_000)
    const b = await guestFor(db, token(2), '', 'Veli', NOW - 3 * 86_400_000)
    await recordMatch(db, { id: 'm1', game: 'okey', code: 'OKAC22', seats: [{ okeyToken: token(1), seat: 0, outcome: 'win', score: 1 }] }, NOW - 30_000)
    await recordMatch(db, { id: 'm2', game: 'domino', code: 'DOMN22', seats: [{ okeyToken: token(1), seat: 0, outcome: 'loss', score: 0 }] }, NOW - 20_000)
    await report(db, a.id, b.id, 'kufur', 'OKAC22', 'kötü söz', NOW - 10_000)
    const part = await databasePart(db, NOW)
    expect(part.today.newPlayers).toBe(1)
    expect(part.today.matches).toBe(2)
    expect(part.today.matchesByGame).toEqual({ okey: 1, domino: 1 })
    expect(part.complaints.open).toBe(1)
    expect(part.complaints.latest[0]).toMatchObject({ targetName: 'Veli', reason: 'kufur' })
    expect(part.days).toHaveLength(14)
    expect(part.days.find((d) => d.day === istanbulDay(NOW - 3 * 86_400_000))?.newPlayers).toBe(1)
  })

  it('bir kaynak okunamazsa ekran yine gelir', async () => {
    const data = await monitorSnapshot({
      online: async () => ({ okey: 3, tavla: 1 }),
      tables: () => Promise.reject(new Error('yok')),
      waiting: async () => 1,
    }, NOW)
    expect(data.online.total).toBe(4)
    expect(data.tables).toEqual([])
    expect(data.summary.waiting).toBe(1)
    expect(data.db).toBe(false)
  })
})

describe('canlı izleme: tarayıcı bildirimleri', () => {
  const post = (path: string, body: unknown) => new Request(`https://ultraentegre.site${path}`, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) })

  it('ziyaret ve hata kaydedilir, geçersiz istek reddedilir', async () => {
    const db = memoryD1()
    expect((await monitorPublicFetch(post('/api/izleme/ziyaret', { kind: 'ziyaret', source: 'google-ads', campaign: 'k1' }), { DB: db }))?.status).toBe(204)
    expect((await monitorPublicFetch(post('/api/izleme/ziyaret', { kind: 'satin-al' }), { DB: db }))?.status).toBe(400)
    expect((await monitorPublicFetch(post('/api/izleme/hata', { page: '/okey/?token=gizli', message: 'x is undefined' }), { DB: db }))?.status).toBe(204)
    expect((await monitorPublicFetch(post('/api/izleme/hata', 'a'.repeat(3000)), { DB: db }))?.status).toBe(413)
    expect(await monitorPublicFetch(new Request('https://ultraentegre.site/api/baska'), { DB: db })).toBeNull()
    const part = await databasePart(db)
    expect(part.traffic[0]).toMatchObject({ source: 'google-ads', campaign: 'k1', ziyaret: 1 })
    expect(part.errors[0]).toMatchObject({ place: 'tarayıcı /okey/', message: 'x is undefined' })
  })

  it('son günler listesi bugünle biter', () => {
    const days = lastDays(14, NOW)
    expect(days).toHaveLength(14)
    expect(days[13]).toBe('2026-12-27')
    expect(days[0]).toBe('2026-12-14')
  })
})
