import { ensureSchema } from './db'

/** Platformun ortak oyuncu kaydı. Bir oyuncu misafir başlar, Google veya Facebook ile girince aynı kayıt korunur. */
export interface PlayerRow {
  id: string; name: string; avatar: string; okey_token: string | null; tavla_token: string | null
  provider: string | null; provider_sub: string | null; locale: string; created_at: number; seen_at: number
}
export type GameKey = 'okey' | '101' | 'tavla' | 'domino' | 'kizma' | 'emlak' | 'satranc' | 'dama' | 'dorttas' | 'reversi' | 'sudoku' | 'kelime'
export interface MatchSeat { okeyToken: string; playerId?: string; tavlaToken?: string; seat: number; outcome: 'win' | 'loss' | 'draw'; score: number; name?: string }

export const SESSION_DAYS = 60
export const OKEY_TOKEN = /^[a-z0-9-]{16,64}$/i
export const TAVLA_TOKEN = /^[\x21-\x7e]{16,80}$/
/** Profilde seçilebilen avatarlar (yüklenen resim yok: denetim gerektirmez). */
export const AVATARS = ['🦁', '🐺', '🦊', '🐻', '🐯', '🦅', '🐬', '🐢', '🦉', '🐎', '🌙', '⭐', '🔥', '🍀', '🎲', '♟️'] as const

const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
const random = (n: number) => hex(crypto.getRandomValues(new Uint8Array(n)))
const newId = () => `p_${random(10)}`
/** Oturum anahtarı veritabanında özetiyle (SHA-256) tutulur; veritabanı sızsa bile oturum çalınamaz. */
export const hashSession = async (raw: string) => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw))))

async function byToken(db: D1Database, okey?: string, tavla?: string): Promise<PlayerRow | null> {
  if (okey && OKEY_TOKEN.test(okey)) {
    const row = await db.prepare('SELECT * FROM players WHERE okey_token = ?').bind(okey).first<PlayerRow>()
    if (row) return row
  }
  if (tavla && TAVLA_TOKEN.test(tavla)) return db.prepare('SELECT * FROM players WHERE tavla_token = ?').bind(tavla).first<PlayerRow>()
  return null
}

async function tokenFree(db: D1Database, column: 'okey_token' | 'tavla_token', token: string) {
  return !(await db.prepare(`SELECT 1 FROM players WHERE ${column} = ?`).bind(token).first())
}

/**
 * Tarayıcının mevcut oyun anahtarlarıyla misafir oyuncuyu bulur ya da açar.
 * Eski çipler ve puanlar bu anahtarlara bağlı olduğu için hiçbir veri taşınmaz veya silinmez.
 */
export async function guestFor(db: D1Database, okey: string, tavla: string, name = 'Oyuncu', now = Date.now()): Promise<PlayerRow> {
  await ensureSchema(db)
  const found = await byToken(db, okey, tavla)
  if (found) {
    // Eksik anahtar varsa ve başkasına ait değilse tamamlanır.
    if (!found.okey_token && OKEY_TOKEN.test(okey) && await tokenFree(db, 'okey_token', okey)) found.okey_token = okey
    if (!found.tavla_token && TAVLA_TOKEN.test(tavla) && await tokenFree(db, 'tavla_token', tavla)) found.tavla_token = tavla
    await db.prepare('UPDATE players SET okey_token = ?, tavla_token = ?, seen_at = ? WHERE id = ?').bind(found.okey_token, found.tavla_token, now, found.id).run()
    return { ...found, seen_at: now }
  }
  const row: PlayerRow = {
    id: newId(), name, avatar: '', okey_token: OKEY_TOKEN.test(okey) ? okey : crypto.randomUUID(),
    tavla_token: TAVLA_TOKEN.test(tavla) ? tavla : random(16), provider: null, provider_sub: null, locale: 'tr', created_at: now, seen_at: now,
  }
  await insertPlayer(db, row)
  return row
}

async function insertPlayer(db: D1Database, r: PlayerRow) {
  await db.prepare('INSERT INTO players (id, name, avatar, okey_token, tavla_token, provider, provider_sub, locale, created_at, seen_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(r.id, r.name, r.avatar, r.okey_token, r.tavla_token, r.provider, r.provider_sub, r.locale, r.created_at, r.seen_at).run()
}

export async function createSession(db: D1Database, playerId: string, now = Date.now()): Promise<string> {
  await ensureSchema(db)
  const raw = random(32)
  await db.prepare('INSERT INTO sessions (id, player_id, until) VALUES (?, ?, ?)').bind(await hashSession(raw), playerId, now + SESSION_DAYS * 86_400_000).run()
  return raw
}

export async function playerFromSession(db: D1Database, raw: string | undefined, now = Date.now()): Promise<PlayerRow | null> {
  if (!raw || !/^[0-9a-f]{64}$/.test(raw)) return null
  await ensureSchema(db)
  return db.prepare('SELECT p.* FROM sessions s JOIN players p ON p.id = s.player_id WHERE s.id = ? AND s.until > ?').bind(await hashSession(raw), now).first<PlayerRow>()
}

export async function endSession(db: D1Database, raw: string) {
  await ensureSchema(db)
  await db.prepare('DELETE FROM sessions WHERE id = ?').bind(await hashSession(raw)).run()
}

export async function purgeSessions(db: D1Database, now = Date.now()) {
  await ensureSchema(db)
  await db.prepare('DELETE FROM sessions WHERE until <= ?').bind(now).run()
}

/**
 * Google/Facebook girişini oyuncuya bağlar: bu hesapla daha önce girilmişse o oyuncu döner;
 * yoksa şu anki misafir oyuncuya bağlanır (misafirin çipleri korunur); misafir de yoksa yeni oyuncu açılır.
 */
export async function linkProvider(
  db: D1Database, provider: string, sub: string, name: string, avatar: string,
  current: PlayerRow | null, tokens: { okey?: string; tavla?: string }, now = Date.now(),
): Promise<PlayerRow> {
  await ensureSchema(db)
  const existing = await db.prepare('SELECT * FROM players WHERE provider = ? AND provider_sub = ?').bind(provider, sub).first<PlayerRow>()
  if (existing) return existing
  // Hesabın oyun anahtarlarına bağlı misafir varsa (çipler orada) önce ona bağlanır.
  const owner = await byToken(db, tokens.okey, tokens.tavla)
  if (owner && !owner.provider) current = owner
  if (current && !current.provider) {
    // Yalnızca hâlâ bağlı hesabı olmayan oyuncuya bağlanır (eşzamanlı iki girişte biri kazanır).
    const attached = await db.prepare('UPDATE players SET provider = ?, provider_sub = ?, name = CASE WHEN name = \'Oyuncu\' THEN ? ELSE name END, seen_at = ? WHERE id = ? AND provider IS NULL')
      .bind(provider, sub, name, now, current.id).run()
    if (attached.meta.changes) return { ...current, provider, provider_sub: sub, name: current.name === 'Oyuncu' ? name : current.name }
  }
  const okey = tokens.okey && OKEY_TOKEN.test(tokens.okey) && await tokenFree(db, 'okey_token', tokens.okey) ? tokens.okey : crypto.randomUUID()
  const tavla = tokens.tavla && TAVLA_TOKEN.test(tokens.tavla) && await tokenFree(db, 'tavla_token', tokens.tavla) ? tokens.tavla : random(16)
  const row: PlayerRow = { id: newId(), name, avatar: '', okey_token: okey, tavla_token: tavla, provider, provider_sub: sub, locale: 'tr', created_at: now, seen_at: now }
  void avatar // Sağlayıcı resmi saklanmaz; oyuncu kendi avatarını seçer.
  await insertPlayer(db, row)
  return row
}

export async function updatePlayer(db: D1Database, id: string, change: { name?: string; avatar?: string }) {
  await ensureSchema(db)
  if (change.name !== undefined) await db.prepare('UPDATE players SET name = ? WHERE id = ?').bind(change.name, id).run()
  if (change.avatar !== undefined) await db.prepare('UPDATE players SET avatar = ? WHERE id = ?').bind(change.avatar, id).run()
}

/** Kazanılan galibiyet ve oynanan el sayısına göre verilen rozetler. */
export function badgesFor(game: GameKey, played: number, wins: number): string[] {
  const out: string[] = []
  if (wins >= 1) out.push(`${game}-ilk-galibiyet`)
  if (wins >= 10) out.push(`${game}-10-galibiyet`)
  if (wins >= 100) out.push(`${game}-100-galibiyet`)
  if (played >= 50) out.push(`${game}-50-el`)
  return out
}

/**
 * Biten bir eli maç geçmişine yazar. Aynı el ikinci kez gelirse (yeniden deneme) bir şey değişmez.
 * Kaydı olmayan oyuncu (ör. hiç ana sayfaya uğramamış) okey anahtarıyla misafir olarak açılır.
 */
export async function recordMatch(db: D1Database, match: { id: string; game: GameKey; code: string; seats: MatchSeat[]; detail?: object }, now = Date.now()) {
  await ensureSchema(db)
  const inserted = await db.prepare('INSERT OR IGNORE INTO matches (id, game, table_code, ended_at, detail) VALUES (?, ?, ?, ?, ?)')
    .bind(match.id, match.game, match.code, now, JSON.stringify(match.detail ?? {})).run()
  if (!inserted.meta.changes) return
  for (const seat of match.seats) {
    // Tek kişilik oyunlar (bulmacalar) oyuncuyu doğrudan oturumdan bilir; masa oyunları okey anahtarıyla gelir.
    const player = seat.playerId ? { id: seat.playerId }
      : seat.tavlaToken && TAVLA_TOKEN.test(seat.tavlaToken) ? await guestFor(db, '', seat.tavlaToken, seat.name ?? 'Oyuncu', now)
        : OKEY_TOKEN.test(seat.okeyToken) ? await guestFor(db, seat.okeyToken, '', seat.name ?? 'Oyuncu', now) : null
    if (!player) continue
    const win = seat.outcome === 'win' ? 1 : 0
    await db.batch([
      db.prepare('INSERT OR IGNORE INTO match_players (match_id, player_id, seat, outcome, score, ended_at) VALUES (?, ?, ?, ?, ?, ?)').bind(match.id, player.id, seat.seat, seat.outcome, seat.score, now),
      db.prepare('INSERT INTO game_stats (player_id, game, played, wins) VALUES (?, ?, 1, ?) ON CONFLICT (player_id, game) DO UPDATE SET played = played + 1, wins = wins + excluded.wins').bind(player.id, match.game, win),
    ])
    const stats = await db.prepare('SELECT played, wins FROM game_stats WHERE player_id = ? AND game = ?').bind(player.id, match.game).first<{ played: number; wins: number }>()
    const earned = badgesFor(match.game, stats?.played ?? 0, stats?.wins ?? 0)
    if (earned.length) await db.batch(earned.map((b) => db.prepare('INSERT OR IGNORE INTO badges (player_id, badge, at) VALUES (?, ?, ?)').bind(player.id, b, now)))
  }
}

export interface ProfileView {
  id: string; name: string; avatar: string; signedIn: boolean; since: number
  games: { game: string; played: number; wins: number }[]
  badges: { badge: string; at: number }[]
  recent: { id: string; game: string; outcome: string; score: number; at: number }[]
}

/** Ortak profil: bütün oyunlardaki istatistik, rozet ve son maçlar. Oyun anahtarları dışarı verilmez. */
export async function profileOf(db: D1Database, id: string): Promise<ProfileView | null> {
  await ensureSchema(db)
  const p = await db.prepare('SELECT * FROM players WHERE id = ?').bind(id).first<PlayerRow>()
  if (!p) return null
  const [games, badges, recent] = await Promise.all([
    db.prepare('SELECT game, played, wins FROM game_stats WHERE player_id = ? ORDER BY played DESC').bind(id).all<{ game: string; played: number; wins: number }>(),
    db.prepare('SELECT badge, at FROM badges WHERE player_id = ? ORDER BY at DESC').bind(id).all<{ badge: string; at: number }>(),
    db.prepare('SELECT mp.match_id AS id, m.game, mp.outcome, mp.score, mp.ended_at AS at FROM match_players mp JOIN matches m ON m.id = mp.match_id WHERE mp.player_id = ? ORDER BY mp.ended_at DESC LIMIT 20')
      .bind(id).all<{ id: string; game: string; outcome: string; score: number; at: number }>(),
  ])
  return { id: p.id, name: p.name, avatar: p.avatar, signedIn: Boolean(p.provider), since: p.created_at, games: games.results, badges: badges.results, recent: recent.results }
}

/** Yönetici yedeği için platform tabloları (oturumlar hariç). */
export async function platformBackup(db: D1Database) {
  await ensureSchema(db)
  const all = (sql: string) => db.prepare(sql).all().then((r) => r.results)
  return {
    players: await all('SELECT * FROM players'),
    game_stats: await all('SELECT * FROM game_stats'),
    badges: await all('SELECT * FROM badges'),
    matches: await all('SELECT * FROM matches ORDER BY ended_at DESC LIMIT 10000'),
    match_players: await all('SELECT * FROM match_players ORDER BY ended_at DESC LIMIT 40000'),
  }
}

/** Masa bileti: oturumdan alınır, 60 saniye geçerli, tek kullanımlık. Oyun anahtarı adres satırında gitmesin diye. */
export const TICKET_MS = 60_000
export async function issueTicket(db: D1Database, playerId: string, now = Date.now()): Promise<string> {
  await ensureSchema(db)
  const raw = random(24)
  await db.batch([
    db.prepare('DELETE FROM tickets WHERE until <= ?').bind(now),
    db.prepare('INSERT INTO tickets (id, player_id, until) VALUES (?, ?, ?)').bind(await hashSession(raw), playerId, now + TICKET_MS),
  ])
  return raw
}

export async function redeemTicket(db: D1Database, raw: string, now = Date.now()): Promise<PlayerRow | null> {
  if (!/^[0-9a-f]{48}$/.test(raw)) return null
  await ensureSchema(db)
  const id = await hashSession(raw)
  const row = await db.prepare('SELECT p.* FROM tickets t JOIN players p ON p.id = t.player_id WHERE t.id = ? AND t.until > ?').bind(id, now).first<PlayerRow>()
  await db.prepare('DELETE FROM tickets WHERE id = ?').bind(id).run()
  return row
}
