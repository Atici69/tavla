/**
 * Yönetim panelinin canlı izleme ekranı: anlık çevrimiçi sayısı, açık masalar (gerçek oyuncu ve Bilgisayar ayrı),
 * son hatalar, açık şikâyetler ve reklamın işe yarayıp yaramadığını gösteren günlük trafik kaynakları.
 *
 * Kişisel veri tutulmaz: trafik yalnızca gün + kaynak + kampanya başına sayı olarak, hatalar gün + yer + mesaj
 * başına sayı olarak saklanır.
 */
import { ensureSchema } from './platform/db'

export const MONITOR_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS traffic (day TEXT NOT NULL, source TEXT NOT NULL, campaign TEXT NOT NULL DEFAULT '', kind TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, source, campaign, kind))`,
  `CREATE TABLE IF NOT EXISTS error_log (day TEXT NOT NULL, place TEXT NOT NULL, message TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, last_at INTEGER NOT NULL, PRIMARY KEY (day, place, message))`,
  `CREATE INDEX IF NOT EXISTS error_log_last ON error_log(last_at)`,
]

const ready = new WeakMap<D1Database, Promise<void>>()
async function monitorSchema(db: D1Database) {
  await ensureSchema(db)
  let done = ready.get(db)
  if (!done) {
    done = db.batch(MONITOR_SCHEMA.map((sql) => db.prepare(sql))).then(() => undefined)
    done.catch(() => ready.delete(db))
    ready.set(db, done)
  }
  return done
}

/** Türkiye gününe göre YYYY-AA-GG. */
export function istanbulDay(at = Date.now()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(new Date(at))
}

const DAY_MS = 86_400_000
export const TRAFFIC_KINDS = ['ziyaret', 'oyun'] as const
export type TrafficKind = (typeof TRAFFIC_KINDS)[number]

/** Kaynak ve kampanya adını kısa, güvenli bir etikete çevirir (küçük harf, harf/rakam/._-). */
export function cleanLabel(value: unknown, fallback: string): string {
  const text = String(value ?? '')
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/[^a-z0-9çğıöşü._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 30)
  return text || fallback
}

/**
 * Hata mesajını kısaltır ve içindeki anahtar, bilet, e-posta gibi ayrıntıları gizler,
 * böylece kayıtta oyuncuya ait bir bilgi kalmaz.
 */
export function cleanMessage(value: unknown): string {
  return String(value ?? '')
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[e-posta]')
    .replace(/([?&](token|key|t|bilet|code|state)=)[^&\s]+/gi, '$1…')
    .replace(/\b[0-9a-f]{16,}\b/gi, '…')
    .replace(/\b[A-Za-z0-9_-]{32,}\b/g, '…')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 200) || 'Bilinmeyen hata'
}

export function cleanPlace(value: unknown): string {
  const text = String(value ?? '').replace(/\?.*$/, '').replace(/[^a-zA-Z0-9çğıöşüÇĞİÖŞÜ/ _.-]+/g, '').trim().slice(0, 40)
  return text || 'bilinmiyor'
}

/** Arada bir eski kayıtları siler: hatalar 14 gün, trafik 120 gün tutulur. */
async function sweep(db: D1Database) {
  if (Math.random() > 0.02) return
  await db.batch([
    db.prepare('DELETE FROM error_log WHERE last_at < ?').bind(Date.now() - 14 * DAY_MS),
    db.prepare('DELETE FROM traffic WHERE day < ?').bind(istanbulDay(Date.now() - 120 * DAY_MS)),
  ])
}

export async function recordTraffic(db: D1Database, kind: TrafficKind, source: string, campaign: string, at = Date.now()) {
  await monitorSchema(db)
  await db.prepare(
    'INSERT INTO traffic (day, source, campaign, kind, n) VALUES (?, ?, ?, ?, 1) ON CONFLICT(day, source, campaign, kind) DO UPDATE SET n = n + 1',
  ).bind(istanbulDay(at), cleanLabel(source, 'dogrudan'), cleanLabel(campaign, ''), kind).run()
  await sweep(db)
}

export async function recordError(db: D1Database, place: string, message: unknown, at = Date.now()) {
  await monitorSchema(db)
  await db.prepare(
    'INSERT INTO error_log (day, place, message, n, last_at) VALUES (?, ?, ?, 1, ?) ON CONFLICT(day, place, message) DO UPDATE SET n = n + 1, last_at = excluded.last_at',
  ).bind(istanbulDay(at), cleanPlace(place), cleanMessage(message), at).run()
  await sweep(db)
}

/** Sunucu hatasını kaydeder; kayıt yazılamazsa sessizce geçer (oyunu asla bozmaz). */
export async function logError(env: { DB?: D1Database }, place: string, error: unknown) {
  if (!env.DB) return
  try { await recordError(env.DB, place, error instanceof Error ? error.message : error) } catch { /* kayıt da yazılamadı */ }
}

export interface TableRow {
  game: string
  name: string
  code: string
  players: number
  seats: number
  /** Gerçek oyuncu olmayan koltuklar (oyun sürüyorsa bunlarda Bilgisayar oynar). */
  bots: number
  playing: boolean
  spectators: number
  salon: string | null
  at: number
}

export interface TrafficRow { source: string; campaign: string; ziyaret: number; oyun: number }
export interface DayRow { day: string; newPlayers: number; activePlayers: number; matches: number; ziyaret: number; oyun: number }

export interface MonitorData {
  at: number
  online: { total: number; byPlace: Record<string, number> }
  tables: TableRow[]
  summary: { openTables: number; playingTables: number; realSeated: number; botSeats: number; spectators: number; waiting: number }
  errors: { place: string; message: string; n: number; last: number }[]
  errorsToday: number
  complaints: { open: number; latest: { id: string; targetName: string | null; reason: string; at: number }[] }
  today: { newPlayers: number; activePlayers: number; matches: number; matchesByGame: Record<string, number> }
  traffic: TrafficRow[]
  days: DayRow[]
  db: boolean
}

/** Son 14 günün listesi (bugün dahil), en yeni sonda. */
export function lastDays(count: number, at = Date.now()): string[] {
  return Array.from({ length: count }, (_, i) => istanbulDay(at - (count - 1 - i) * DAY_MS))
    .filter((day, i, all) => all.indexOf(day) === i)
}

/** Bir Türkiye gününün başlangıç anı (ms). */
export function dayStart(day: string): number {
  // İstanbul UTC+3, yaz saati yok.
  return Date.parse(`${day}T00:00:00+03:00`)
}

/** Masa listesinden özet sayıları çıkarır. */
export function summarize(tables: TableRow[], waiting: number) {
  return {
    openTables: tables.length,
    playingTables: tables.filter((t) => t.playing).length,
    realSeated: tables.reduce((sum, t) => sum + t.players, 0),
    botSeats: tables.reduce((sum, t) => sum + (t.playing ? t.bots : 0), 0),
    spectators: tables.reduce((sum, t) => sum + t.spectators, 0),
    waiting,
  }
}

/** D1'den bugünkü ve son günlerin sayıları, trafik kaynakları, hatalar ve şikâyetler. */
export async function databasePart(db: D1Database, at = Date.now()) {
  await monitorSchema(db)
  const days = lastDays(14, at)
  const today = days[days.length - 1]
  const since = dayStart(days[0])
  const todayStart = dayStart(today)
  const weekAgo = days[Math.max(0, days.length - 7)]
  const [created, seen, matches, byGame, traffic, trafficDays, errors, errorsToday, openCount, latest] = await Promise.all([
    db.prepare('SELECT created_at AS at FROM players WHERE created_at >= ?').bind(since).all<{ at: number }>(),
    db.prepare('SELECT COUNT(*) AS n FROM players WHERE seen_at >= ?').bind(todayStart).first<{ n: number }>(),
    db.prepare('SELECT ended_at AS at FROM matches WHERE ended_at >= ?').bind(since).all<{ at: number }>(),
    db.prepare('SELECT game, COUNT(*) AS n FROM matches WHERE ended_at >= ? GROUP BY game').bind(todayStart).all<{ game: string; n: number }>(),
    db.prepare('SELECT source, campaign, kind, SUM(n) AS n FROM traffic WHERE day >= ? GROUP BY source, campaign, kind').bind(weekAgo).all<{ source: string; campaign: string; kind: string; n: number }>(),
    db.prepare('SELECT day, kind, SUM(n) AS n FROM traffic WHERE day >= ? GROUP BY day, kind').bind(days[0]).all<{ day: string; kind: string; n: number }>(),
    db.prepare('SELECT place, message, SUM(n) AS n, MAX(last_at) AS last FROM error_log WHERE last_at >= ? GROUP BY place, message ORDER BY last DESC LIMIT 30').bind(at - DAY_MS).all<{ place: string; message: string; n: number; last: number }>(),
    db.prepare('SELECT COALESCE(SUM(n), 0) AS n FROM error_log WHERE day = ?').bind(today).first<{ n: number }>(),
    db.prepare('SELECT COUNT(*) AS n FROM reports WHERE status = \'acik\'').first<{ n: number }>(),
    db.prepare(`SELECT r.id, r.reason, r.at, p.name AS targetName FROM reports r LEFT JOIN players p ON p.id = r.target WHERE r.status = 'acik' ORDER BY r.at DESC LIMIT 5`).all<{ id: string; reason: string; at: number; targetName: string | null }>(),
  ])
  const dayOf = (ms: number) => istanbulDay(ms)
  const rows = new Map<string, DayRow>(days.map((day) => [day, { day, newPlayers: 0, activePlayers: 0, matches: 0, ziyaret: 0, oyun: 0 }]))
  for (const r of created.results) { const row = rows.get(dayOf(r.at)); if (row) row.newPlayers += 1 }
  for (const r of matches.results) { const row = rows.get(dayOf(r.at)); if (row) row.matches += 1 }
  for (const r of trafficDays.results) { const row = rows.get(r.day); if (row && (r.kind === 'ziyaret' || r.kind === 'oyun')) row[r.kind] += Number(r.n) }
  rows.get(today)!.activePlayers = Number(seen?.n ?? 0)

  const sources = new Map<string, TrafficRow>()
  for (const r of traffic.results) {
    const key = `${r.source}\u0000${r.campaign}`
    const row = sources.get(key) ?? { source: r.source, campaign: r.campaign, ziyaret: 0, oyun: 0 }
    if (r.kind === 'ziyaret' || r.kind === 'oyun') row[r.kind] += Number(r.n)
    sources.set(key, row)
  }
  const todayRow = rows.get(today)!
  return {
    errors: errors.results.map((e) => ({ ...e, n: Number(e.n), last: Number(e.last) })),
    errorsToday: Number(errorsToday?.n ?? 0),
    complaints: { open: Number(openCount?.n ?? 0), latest: latest.results },
    today: {
      newPlayers: todayRow.newPlayers,
      activePlayers: todayRow.activePlayers,
      matches: todayRow.matches,
      matchesByGame: Object.fromEntries(byGame.results.map((g) => [g.game, Number(g.n)])),
    },
    traffic: [...sources.values()].sort((a, b) => b.ziyaret - a.ziyaret || b.oyun - a.oyun).slice(0, 30),
    days: [...rows.values()],
  }
}

const EMPTY_DB = {
  errors: [], errorsToday: 0, complaints: { open: 0, latest: [] },
  today: { newPlayers: 0, activePlayers: 0, matches: 0, matchesByGame: {} }, traffic: [], days: [],
}

export interface MonitorSources {
  online: () => Promise<Record<string, number>>
  tables: () => Promise<TableRow[]>
  waiting: () => Promise<number>
  db?: D1Database
}

/** Canlı izleme verisinin tamamı. Bir kaynak okunamazsa o bölüm boş gelir, ekran yine açılır. */
export async function monitorSnapshot(sources: MonitorSources, at = Date.now()): Promise<MonitorData> {
  const [byPlace, tables, waiting, dbPart] = await Promise.all([
    sources.online().catch(() => ({} as Record<string, number>)),
    sources.tables().catch(() => [] as TableRow[]),
    sources.waiting().catch(() => 0),
    sources.db ? databasePart(sources.db, at).catch((error) => { console.error('izleme', error); return EMPTY_DB }) : Promise.resolve(EMPTY_DB),
  ])
  const sorted = [...tables].sort((a, b) => Number(b.playing) - Number(a.playing) || b.players - a.players || a.game.localeCompare(b.game))
  return {
    at,
    online: { total: Object.values(byPlace).reduce((s, n) => s + n, 0), byPlace },
    tables: sorted,
    summary: summarize(sorted, waiting),
    ...dbPart,
    db: Boolean(sources.db),
  }
}

/** Tarayıcıdan gelen trafik ve hata bildirimleri. Oturum gerekmez; IP hız sınırı geçerlidir. */
export async function monitorPublicFetch(request: Request, env: { DB?: D1Database }): Promise<Response | null> {
  const url = new URL(request.url)
  if (url.pathname !== '/api/izleme/ziyaret' && url.pathname !== '/api/izleme/hata') return null
  if (request.method !== 'POST') return new Response('Yöntem yok', { status: 405 })
  if (!env.DB) return new Response(null, { status: 204 })
  const text = await request.text().catch(() => '')
  if (text.length > 2000) return new Response('Çok büyük', { status: 413 })
  let data: Record<string, unknown> = {}
  try { data = JSON.parse(text || '{}') as Record<string, unknown> } catch { return new Response('Geçersiz', { status: 400 }) }
  try {
    if (url.pathname === '/api/izleme/ziyaret') {
      const kind = data.kind
      if (kind !== 'ziyaret' && kind !== 'oyun') return new Response('Geçersiz', { status: 400 })
      await recordTraffic(env.DB, kind, String(data.source ?? ''), String(data.campaign ?? ''))
    } else {
      await recordError(env.DB, `tarayıcı ${cleanPlace(data.page)}`, data.message)
    }
  } catch (error) { console.error('izleme kaydı', error) }
  return new Response(null, { status: 204 })
}

const SALON_GAME_NAMES: Record<string, string> = { okey: 'Okey', '101': '101 Okey', tavla: 'Tavla' }

/**
 * Salon masalarını (Okey, 101, Tavla) ve yeni oyun masalarını tek listeye çevirir.
 * Okey/101'de ve yeni oyunlarda gerçek oyuncu olmayan koltukta Bilgisayar oynar; Tavla'da boş koltuk rakip bekler.
 */
export function tableRows(
  salon: { game: string; code: string; players: string[]; seats: number; playing: boolean; at: number }[],
  games: { game: string; code: string; players: string[]; seats: number; playing: boolean; spectators: number; at: number }[],
  names: { salonOf: (game: string, code: string) => string | null; gameName: (game: string) => string },
): TableRow[] {
  const fromSalon = salon.map((t) => ({
    game: t.game, name: SALON_GAME_NAMES[t.game] ?? t.game, code: t.code, players: t.players.length, seats: t.seats,
    bots: t.game === 'tavla' ? 0 : Math.max(0, t.seats - t.players.length), playing: t.playing, spectators: 0,
    salon: names.salonOf(t.game, t.code), at: t.at,
  }))
  const fromGames = games.map((t) => ({
    game: t.game, name: names.gameName(t.game), code: t.code, players: t.players.length, seats: t.seats,
    bots: Math.max(0, t.seats - t.players.length), playing: t.playing, spectators: t.spectators,
    salon: null, at: t.at,
  }))
  return [...fromSalon, ...fromGames]
}
