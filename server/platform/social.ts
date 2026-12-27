import { ensureSchema } from './db'
import { gameIds } from '../../src/games/registry'

/** Arkadaşlık, davet bağlantısı, bildirim merkezi, engelleme ve şikâyet. Hepsi platform oyuncu kimliğiyle çalışır. */
export type FriendStatus = 'bekliyor' | 'arkadas'
export interface FriendRow { id: string; name: string; avatar: string; status: FriendStatus; incoming: boolean; at: number }
export type NotificationKind = 'arkadas-istegi' | 'arkadas-kabul' | 'masa-daveti' | 'turnuva-mac' | 'turnuva-bitti'
export interface NotificationRow { id: string; kind: NotificationKind; data: Record<string, string>; at: number; seen: boolean }
export const REPORT_REASONS = ['kufur', 'taciz', 'hile', 'spam', 'diger'] as const
export type ReportReason = (typeof REPORT_REASONS)[number]
export const MAX_FRIENDS = 200

const hex = (n: number) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, '0')).join('')
const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const inviteCode = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => INVITE_ALPHABET[b % INVITE_ALPHABET.length]).join('')
/** Arkadaşlık satırı her çift için tek: küçük kimlik "a", büyük kimlik "b". */
const pair = (x: string, y: string) => (x < y ? [x, y] : [y, x]) as [string, string]

export async function notify(db: D1Database, playerId: string, kind: NotificationKind, data: Record<string, string>, now = Date.now()) {
  await db.prepare('INSERT INTO notifications (id, player_id, kind, data, at) VALUES (?, ?, ?, ?, ?)').bind(`n_${hex(10)}`, playerId, kind, JSON.stringify(data), now).run()
  // En fazla son 100 bildirim tutulur.
  await db.prepare('DELETE FROM notifications WHERE player_id = ? AND id NOT IN (SELECT id FROM notifications WHERE player_id = ? ORDER BY at DESC LIMIT 100)').bind(playerId, playerId).run()
}

export async function isBlocked(db: D1Database, by: string, who: string) {
  return Boolean(await db.prepare('SELECT 1 FROM blocks WHERE player_id = ? AND blocked_id = ?').bind(by, who).first())
}

async function nameOf(db: D1Database, id: string) {
  return (await db.prepare('SELECT name FROM players WHERE id = ?').bind(id).first<{ name: string }>())?.name ?? null
}

async function friendCount(db: D1Database, id: string) {
  return (await db.prepare('SELECT COUNT(*) AS n FROM friendships WHERE (a = ? OR b = ?)').bind(id, id).first<{ n: number }>())?.n ?? 0
}

export class SocialError extends Error {}

/** Arkadaşlık isteği gönderir. Karşı taraf zaten istek göndermişse doğrudan arkadaş olunur. */
export async function requestFriend(db: D1Database, from: string, to: string, now = Date.now()): Promise<FriendStatus> {
  await ensureSchema(db)
  if (from === to) throw new SocialError('Kendine istek gönderemezsin.')
  const toName = await nameOf(db, to)
  if (!toName) throw new SocialError('Oyuncu bulunamadı.')
  if (await isBlocked(db, to, from)) throw new SocialError('Bu oyuncuya istek gönderilemiyor.')
  if (await isBlocked(db, from, to)) throw new SocialError('Bu oyuncuyu engellemişsin, önce engeli kaldır.')
  const [a, b] = pair(from, to)
  const row = await db.prepare('SELECT status, requested_by FROM friendships WHERE a = ? AND b = ?').bind(a, b).first<{ status: FriendStatus; requested_by: string }>()
  if (row?.status === 'arkadas') return 'arkadas'
  if (row && row.requested_by === to) return acceptFriend(db, from, to, now)
  if (row) return 'bekliyor'
  if (await friendCount(db, from) >= MAX_FRIENDS) throw new SocialError(`En fazla ${MAX_FRIENDS} arkadaşın olabilir.`)
  await db.prepare('INSERT INTO friendships (a, b, status, requested_by, at) VALUES (?, ?, \'bekliyor\', ?, ?)').bind(a, b, from, now).run()
  await notify(db, to, 'arkadas-istegi', { from, name: (await nameOf(db, from)) ?? 'Oyuncu' }, now)
  return 'bekliyor'
}

/** Bekleyen isteği kabul eder (yalnızca isteği alan taraf kabul edebilir). */
export async function acceptFriend(db: D1Database, me: string, other: string, now = Date.now()): Promise<FriendStatus> {
  await ensureSchema(db)
  const [a, b] = pair(me, other)
  const done = await db.prepare('UPDATE friendships SET status = \'arkadas\', at = ? WHERE a = ? AND b = ? AND status = \'bekliyor\' AND requested_by = ?').bind(now, a, b, other).run()
  if (!done.meta.changes) throw new SocialError('Bekleyen bir istek yok.')
  await notify(db, other, 'arkadas-kabul', { from: me, name: (await nameOf(db, me)) ?? 'Oyuncu' }, now)
  return 'arkadas'
}

/** İsteği reddeder ya da arkadaşlıktan çıkarır. */
export async function removeFriend(db: D1Database, me: string, other: string) {
  await ensureSchema(db)
  const [a, b] = pair(me, other)
  await db.prepare('DELETE FROM friendships WHERE a = ? AND b = ?').bind(a, b).run()
}

export async function friendsOf(db: D1Database, me: string): Promise<FriendRow[]> {
  await ensureSchema(db)
  const rows = await db.prepare(
    `SELECT p.id, p.name, p.avatar, f.status, f.requested_by, f.at FROM friendships f
     JOIN players p ON p.id = CASE WHEN f.a = ?1 THEN f.b ELSE f.a END
     WHERE f.a = ?1 OR f.b = ?1 ORDER BY f.status DESC, p.name`,
  ).bind(me).all<{ id: string; name: string; avatar: string; status: FriendStatus; requested_by: string; at: number }>()
  return rows.results.map((r) => ({ id: r.id, name: r.name, avatar: r.avatar, status: r.status, incoming: r.status === 'bekliyor' && r.requested_by !== me, at: r.at }))
}

export async function areFriends(db: D1Database, x: string, y: string) {
  const [a, b] = pair(x, y)
  return Boolean(await db.prepare('SELECT 1 FROM friendships WHERE a = ? AND b = ? AND status = \'arkadas\'').bind(a, b).first())
}

/** Oyuncunun davet kodu (yoksa açılır). Bağlantıyı açan kişi, kodun sahibine arkadaşlık isteği gönderir. */
export async function inviteCodeOf(db: D1Database, me: string, now = Date.now()): Promise<string> {
  await ensureSchema(db)
  const found = await db.prepare('SELECT code FROM invites WHERE player_id = ?').bind(me).first<{ code: string }>()
  if (found) return found.code
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = inviteCode()
    const r = await db.prepare('INSERT OR IGNORE INTO invites (code, player_id, at) VALUES (?, ?, ?)').bind(code, me, now).run()
    if (r.meta.changes) return code
  }
  throw new SocialError('Davet kodu oluşturulamadı.')
}

/**
 * Davet bağlantısından gelen oyuncu: davet eden bağlantıyı kendisi paylaştığı için arkadaşlık doğrudan kurulur.
 * Kod yanlışsa veya engel varsa hata verir.
 */
export async function acceptInvite(db: D1Database, me: string, code: string, now = Date.now()): Promise<{ friend: string; name: string }> {
  await ensureSchema(db)
  if (!/^[A-Z2-9]{8}$/.test(code)) throw new SocialError('Davet bağlantısı geçersiz.')
  const owner = (await db.prepare('SELECT player_id FROM invites WHERE code = ?').bind(code).first<{ player_id: string }>())?.player_id
  if (!owner) throw new SocialError('Davet bağlantısı geçersiz.')
  if (owner === me) throw new SocialError('Kendi davet bağlantını açtın.')
  if (await isBlocked(db, owner, me) || await isBlocked(db, me, owner)) throw new SocialError('Bu davet kullanılamıyor.')
  const [a, b] = pair(me, owner)
  await db.prepare('INSERT INTO friendships (a, b, status, requested_by, at) VALUES (?, ?, \'arkadas\', ?, ?) ON CONFLICT (a, b) DO UPDATE SET status = \'arkadas\', at = excluded.at').bind(a, b, owner, now).run()
  const name = (await nameOf(db, owner)) ?? 'Oyuncu'
  await notify(db, owner, 'arkadas-kabul', { from: me, name: (await nameOf(db, me)) ?? 'Oyuncu' }, now)
  return { friend: owner, name }
}

/** Arkadaşı masaya çağırır: yalnızca arkadaşlara, geçerli oyun ve masa koduyla. */
export async function inviteToTable(db: D1Database, me: string, to: string, game: string, code: string, now = Date.now()) {
  await ensureSchema(db)
  if (!['okey', '101', 'tavla', ...gameIds()].includes(game)) throw new SocialError('Bilinmeyen oyun.')
  if (!/^[A-Z0-9]{6}$/.test(code)) throw new SocialError('Masa kodu geçersiz.')
  if (!(await areFriends(db, me, to))) throw new SocialError('Yalnızca arkadaşlarını masaya çağırabilirsin.')
  if (await isBlocked(db, to, me)) throw new SocialError('Bu oyuncu davet alamıyor.')
  await notify(db, to, 'masa-daveti', { from: me, name: (await nameOf(db, me)) ?? 'Oyuncu', game, code }, now)
}

export async function notificationsOf(db: D1Database, me: string): Promise<NotificationRow[]> {
  await ensureSchema(db)
  const rows = await db.prepare('SELECT id, kind, data, at, seen FROM notifications WHERE player_id = ? ORDER BY at DESC LIMIT 50').bind(me).all<{ id: string; kind: NotificationKind; data: string; at: number; seen: number }>()
  return rows.results.map((r) => ({ id: r.id, kind: r.kind, data: JSON.parse(r.data) as Record<string, string>, at: r.at, seen: Boolean(r.seen) }))
}

export async function markSeen(db: D1Database, me: string) {
  await ensureSchema(db)
  await db.prepare('UPDATE notifications SET seen = 1 WHERE player_id = ? AND seen = 0').bind(me).run()
}

/** Engeller: engellenen oyuncu istek ve masa daveti gönderemez, sohbet mesajları gizlenir; arkadaşlık varsa kalkar. */
export async function block(db: D1Database, me: string, who: string, now = Date.now()) {
  await ensureSchema(db)
  if (me === who) throw new SocialError('Kendini engelleyemezsin.')
  if (!(await nameOf(db, who))) throw new SocialError('Oyuncu bulunamadı.')
  await db.prepare('INSERT OR IGNORE INTO blocks (player_id, blocked_id, at) VALUES (?, ?, ?)').bind(me, who, now).run()
  await removeFriend(db, me, who)
}

export async function unblock(db: D1Database, me: string, who: string) {
  await ensureSchema(db)
  await db.prepare('DELETE FROM blocks WHERE player_id = ? AND blocked_id = ?').bind(me, who).run()
}

export async function blockedBy(db: D1Database, me: string): Promise<{ id: string; name: string }[]> {
  await ensureSchema(db)
  return (await db.prepare('SELECT p.id, p.name FROM blocks b JOIN players p ON p.id = b.blocked_id WHERE b.player_id = ? ORDER BY b.at DESC').bind(me).all<{ id: string; name: string }>()).results
}

/** Şikâyet: yönetim panelindeki kuyruğa düşer. Aynı kişi aynı oyuncuyu günde en fazla 3 kez şikâyet edebilir. */
export async function report(db: D1Database, me: string, target: string, reason: string, context: string, text: string, now = Date.now()) {
  await ensureSchema(db)
  if (me === target) throw new SocialError('Kendini şikâyet edemezsin.')
  if (!(REPORT_REASONS as readonly string[]).includes(reason)) throw new SocialError('Şikâyet nedeni seç.')
  if (!(await nameOf(db, target))) throw new SocialError('Oyuncu bulunamadı.')
  const recent = await db.prepare('SELECT COUNT(*) AS n FROM reports WHERE reporter = ? AND target = ? AND at > ?').bind(me, target, now - 86_400_000).first<{ n: number }>()
  if ((recent?.n ?? 0) >= 3) throw new SocialError('Bu oyuncu için bugün yeterince şikâyet gönderdin, inceleniyor.')
  await db.prepare('INSERT INTO reports (id, reporter, target, reason, context, text, at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(`r_${hex(10)}`, me, target, reason, context.slice(0, 40), text.slice(0, 300), now).run()
}

export interface ReportView { id: string; reporter: string; reporterName: string; target: string; targetName: string; reason: string; context: string; text: string; at: number; status: string; targetReports: number }

export async function reportsFor(db: D1Database, status: 'acik' | 'kapali' = 'acik'): Promise<ReportView[]> {
  await ensureSchema(db)
  return (await db.prepare(
    `SELECT r.*, pr.name AS reporterName, pt.name AS targetName,
       (SELECT COUNT(*) FROM reports x WHERE x.target = r.target) AS targetReports
     FROM reports r LEFT JOIN players pr ON pr.id = r.reporter LEFT JOIN players pt ON pt.id = r.target
     WHERE r.status = ? ORDER BY r.at DESC LIMIT 200`,
  ).bind(status).all<ReportView>()).results
}

export async function closeReport(db: D1Database, id: string) {
  await ensureSchema(db)
  await db.prepare('UPDATE reports SET status = \'kapali\' WHERE id = ?').bind(id).run()
}
