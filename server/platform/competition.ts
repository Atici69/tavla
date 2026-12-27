import { ensureSchema } from './db'
import { notify, SocialError } from './social'
import { GAMES, isGameId } from '../../src/games/registry'
import {
  dayKey, firstRound, levelOf, nextSlot, periodStart, progressOf, QUESTS, roundsOf, TOURNAMENT_SIZES, weekKey, xpFor, type Period,
} from '../../src/site/competition'
import { cleanChat } from '../../src/site/chat'

/** Ligler (dönemlik puan tablosu), ücretsiz eleme turnuvaları, günlük ve haftalık görevler, platform seviyesi. Ödül yok; yalnızca rozet ve deneyim. */
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS tournaments (id TEXT PRIMARY KEY, game TEXT NOT NULL, name TEXT NOT NULL, size INTEGER NOT NULL, status TEXT NOT NULL, created_by TEXT NOT NULL, created_at INTEGER NOT NULL, started_at INTEGER, winner TEXT)`,
  `CREATE INDEX IF NOT EXISTS tournaments_status ON tournaments(status, created_at)`,
  `CREATE TABLE IF NOT EXISTS tournament_players (tid TEXT NOT NULL, player_id TEXT NOT NULL, name TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (tid, player_id))`,
  `CREATE TABLE IF NOT EXISTS tournament_matches (tid TEXT NOT NULL, round INTEGER NOT NULL, slot INTEGER NOT NULL, a TEXT, b TEXT, winner TEXT, how TEXT, table_code TEXT UNIQUE, deadline INTEGER, joined TEXT NOT NULL DEFAULT '', PRIMARY KEY (tid, round, slot))`,
  `CREATE TABLE IF NOT EXISTS quest_claims (player_id TEXT NOT NULL, period_key TEXT NOT NULL, quest TEXT NOT NULL, xp INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (player_id, period_key, quest))`,
]
const ready = new WeakMap<D1Database, Promise<void>>()
export async function schema(db: D1Database) {
  await ensureSchema(db)
  let p = ready.get(db)
  if (!p) { p = db.batch(SCHEMA.map((s) => db.prepare(s))).then(() => undefined); ready.set(db, p) }
  return p
}

export const NO_SHOW_MS = 15 * 60_000
export const MAX_OPEN_CREATED = 2
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const randomCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('')
const hex = (n: number) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, '0')).join('')
function secureShuffle<T>(list: T[]): T[] {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i -= 1) { const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1); [out[i], out[j]] = [out[j], out[i]] }
  return out
}
/** Turnuvaya uygun oyunlar: iki kişiyle oynanabilenler. */
export const tournamentGames = () => Object.keys(GAMES).filter((id) => isGameId(id) && GAMES[id].module.players.includes(2))

// ---------- Ligler ----------
export interface LeagueRow { id: string; name: string; avatar: string; points: number; wins: number; played: number }
export async function league(db: D1Database, game: string, period: Period, now = Date.now()): Promise<LeagueRow[]> {
  await schema(db)
  const since = periodStart(period, now)
  const filter = game === 'hepsi' ? '' : 'AND m.game = ?'
  const sql = `SELECT p.id, p.name, p.avatar,
      SUM(CASE mp.outcome WHEN 'win' THEN 3 WHEN 'draw' THEN 1 ELSE 0 END) AS points,
      SUM(CASE mp.outcome WHEN 'win' THEN 1 ELSE 0 END) AS wins, COUNT(*) AS played
    FROM match_players mp JOIN matches m ON m.id = mp.match_id JOIN players p ON p.id = mp.player_id
    WHERE mp.ended_at >= ? ${filter} GROUP BY p.id ORDER BY points DESC, wins DESC, played ASC LIMIT 50`
  const stmt = game === 'hepsi' ? db.prepare(sql).bind(since) : db.prepare(sql).bind(since, game)
  return (await stmt.all<LeagueRow>()).results
}

// ---------- Görevler ve seviye ----------
export async function questsOf(db: D1Database, playerId: string, now = Date.now()) {
  await schema(db)
  const since = periodStart('hafta', now) < periodStart('gun', now) ? periodStart('hafta', now) : periodStart('gun', now)
  const [matches, claims] = await Promise.all([
    db.prepare('SELECT m.game, mp.outcome, mp.ended_at AS at FROM match_players mp JOIN matches m ON m.id = mp.match_id WHERE mp.player_id = ? AND mp.ended_at >= ?').bind(playerId, since).all<{ game: string; outcome: string; at: number }>(),
    db.prepare('SELECT period_key, quest FROM quest_claims WHERE player_id = ? AND period_key IN (?, ?)').bind(playerId, dayKey(now), weekKey(now)).all<{ period_key: string; quest: string }>(),
  ])
  const claimed = new Set(claims.results.map((c) => `${c.period_key}:${c.quest}`))
  return QUESTS.map((q) => {
    const key = q.period === 'gun' ? dayKey(now) : weekKey(now)
    return { ...q, progress: Math.min(q.goal, progressOf(q, matches.results, now)), claimed: claimed.has(`${key}:${q.id}`) }
  })
}

export async function levelInfo(db: D1Database, playerId: string) {
  await schema(db)
  const [stats, quests] = await Promise.all([
    db.prepare('SELECT COALESCE(SUM(played), 0) AS played, COALESCE(SUM(wins), 0) AS wins FROM game_stats WHERE player_id = ?').bind(playerId).first<{ played: number; wins: number }>(),
    db.prepare('SELECT COALESCE(SUM(xp), 0) AS xp FROM quest_claims WHERE player_id = ?').bind(playerId).first<{ xp: number }>(),
  ])
  const xp = xpFor(stats?.played ?? 0, stats?.wins ?? 0, quests?.xp ?? 0)
  return { xp, level: levelOf(xp) }
}

/** Biten görevin ödülü: deneyim puanı ve seviye rozeti. Aynı görev aynı dönemde bir kez alınır. */
export async function claimQuest(db: D1Database, playerId: string, questId: string, now = Date.now()) {
  const quest = (await questsOf(db, playerId, now)).find((q) => q.id === questId)
  if (!quest) throw new SocialError('Görev bulunamadı.')
  if (quest.claimed) throw new SocialError('Bu görevin ödülünü zaten aldın.')
  if (quest.progress < quest.goal) throw new SocialError('Görev henüz bitmedi.')
  const before = (await levelInfo(db, playerId)).level
  await db.prepare('INSERT OR IGNORE INTO quest_claims (player_id, period_key, quest, xp, at) VALUES (?, ?, ?, ?, ?)')
    .bind(playerId, quest.period === 'gun' ? dayKey(now) : weekKey(now), quest.id, quest.xp, now).run()
  const after = await levelInfo(db, playerId)
  const badges = [5, 10, 20, 50].filter((l) => before < l && after.level >= l).map((l) => `seviye-${l}`)
  if (badges.length) await db.batch(badges.map((b) => db.prepare('INSERT OR IGNORE INTO badges (player_id, badge, at) VALUES (?, ?, ?)').bind(playerId, b, now)))
  return after
}

// ---------- Turnuvalar ----------
export interface TournamentRow { id: string; game: string; name: string; size: number; status: 'kayit' | 'oynaniyor' | 'bitti'; created_by: string; created_at: number; started_at: number | null; winner: string | null }
interface MatchRow { tid: string; round: number; slot: number; a: string | null; b: string | null; winner: string | null; how: string | null; table_code: string | null; deadline: number | null; joined: string }

const cleanTitle = (value: unknown) => {
  const name = String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, 40)
  return name.length >= 3 && cleanChat(name) === name ? name : null
}

export async function createTournament(db: D1Database, me: { id: string; name: string }, game: string, size: number, title: unknown, now = Date.now()) {
  await schema(db)
  if (!tournamentGames().includes(game)) throw new SocialError('Bu oyunda turnuva açılamaz.')
  if (!(TOURNAMENT_SIZES as readonly number[]).includes(size)) throw new SocialError('Turnuva 8, 16, 32 ya da 64 kişilik olabilir.')
  const name = cleanTitle(title)
  if (!name) throw new SocialError('Turnuva adı 3 ile 40 karakter arasında olmalı ve uygunsuz sözcük içermemeli.')
  const open = await db.prepare("SELECT COUNT(*) AS n FROM tournaments WHERE created_by = ? AND status != 'bitti'").bind(me.id).first<{ n: number }>()
  if ((open?.n ?? 0) >= MAX_OPEN_CREATED) throw new SocialError(`Aynı anda en fazla ${MAX_OPEN_CREATED} açık turnuvan olabilir.`)
  const id = `t_${hex(8)}`
  await db.batch([
    db.prepare("INSERT INTO tournaments (id, game, name, size, status, created_by, created_at) VALUES (?, ?, ?, ?, 'kayit', ?, ?)").bind(id, game, name, size, me.id, now),
    db.prepare('INSERT INTO tournament_players (tid, player_id, name, at) VALUES (?, ?, ?, ?)').bind(id, me.id, me.name, now),
  ])
  return id
}

async function tournament(db: D1Database, tid: string) {
  const t = await db.prepare('SELECT * FROM tournaments WHERE id = ?').bind(tid).first<TournamentRow>()
  if (!t) throw new SocialError('Turnuva bulunamadı.')
  return t
}

async function openMatch(db: D1Database, t: TournamentRow, round: number, slot: number, a: string, b: string, now: number) {
  const code = randomCode()
  await db.prepare('INSERT INTO tournament_matches (tid, round, slot, a, b, table_code, deadline) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (tid, round, slot) DO UPDATE SET a = excluded.a, b = excluded.b, table_code = excluded.table_code, deadline = excluded.deadline')
    .bind(t.id, round, slot, a, b, code, now + NO_SHOW_MS).run()
  for (const p of [a, b]) await notify(db, p, 'turnuva-mac', { tid: t.id, name: t.name, game: t.game, code }, now)
}

export async function joinTournament(db: D1Database, me: { id: string; name: string }, tid: string, now = Date.now()) {
  await schema(db)
  const t = await tournament(db, tid)
  if (t.status !== 'kayit') throw new SocialError('Bu turnuvanın kaydı kapandı.')
  const joined = await db.prepare('INSERT OR IGNORE INTO tournament_players (tid, player_id, name, at) SELECT ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM tournament_players WHERE tid = ?) < ?')
    .bind(tid, me.id, me.name, now, tid, t.size).run()
  if (!joined.meta.changes) {
    const already = await db.prepare('SELECT 1 FROM tournament_players WHERE tid = ? AND player_id = ?').bind(tid, me.id).first()
    if (!already) throw new SocialError('Turnuva doldu.')
  }
  const count = (await db.prepare('SELECT COUNT(*) AS n FROM tournament_players WHERE tid = ?').bind(tid).first<{ n: number }>())?.n ?? 0
  if (count >= t.size) {
    // Yalnızca bir istek turnuvayı başlatır.
    const started = await db.prepare("UPDATE tournaments SET status = 'oynaniyor', started_at = ? WHERE id = ? AND status = 'kayit'").bind(now, tid).run()
    if (started.meta.changes) {
      const players = secureShuffle((await db.prepare('SELECT player_id FROM tournament_players WHERE tid = ?').bind(tid).all<{ player_id: string }>()).results.map((r) => r.player_id))
      const pairs = firstRound(players)
      for (let slot = 0; slot < pairs.length; slot += 1) await openMatch(db, t, 0, slot, pairs[slot][0], pairs[slot][1], now)
    }
  }
}

export async function leaveTournament(db: D1Database, me: string, tid: string) {
  await schema(db)
  const t = await tournament(db, tid)
  if (t.status !== 'kayit') throw new SocialError('Turnuva başladı, artık ayrılamazsın.')
  await db.prepare('DELETE FROM tournament_players WHERE tid = ? AND player_id = ?').bind(tid, me).run()
  const left = (await db.prepare('SELECT COUNT(*) AS n FROM tournament_players WHERE tid = ?').bind(tid).first<{ n: number }>())?.n ?? 0
  if (left === 0) await db.prepare('DELETE FROM tournaments WHERE id = ?').bind(tid).run()
}

async function decide(db: D1Database, t: TournamentRow, m: MatchRow, winner: string, how: 'oyun' | 'hukmen', now: number) {
  const done = await db.prepare('UPDATE tournament_matches SET winner = ?, how = ? WHERE tid = ? AND round = ? AND slot = ? AND winner IS NULL').bind(winner, how, t.id, m.round, m.slot).run()
  if (!done.meta.changes) return
  if (m.round + 1 >= roundsOf(t.size)) {
    await db.prepare("UPDATE tournaments SET status = 'bitti', winner = ? WHERE id = ?").bind(winner, t.id).run()
    await db.prepare('INSERT OR IGNORE INTO badges (player_id, badge, at) VALUES (?, ?, ?)').bind(winner, `${t.game}-turnuva-sampiyonu`, now).run()
    const players = (await db.prepare('SELECT player_id, name FROM tournament_players WHERE tid = ?').bind(t.id).all<{ player_id: string; name: string }>()).results
    const champion = players.find((p) => p.player_id === winner)?.name ?? 'Oyuncu'
    for (const p of players) await notify(db, p.player_id, 'turnuva-bitti', { tid: t.id, name: t.name, champion }, now)
    return
  }
  const next = nextSlot(m.round, m.slot)
  await db.prepare(`INSERT INTO tournament_matches (tid, round, slot, ${next.side}) VALUES (?, ?, ?, ?) ON CONFLICT (tid, round, slot) DO UPDATE SET ${next.side} = excluded.${next.side}`)
    .bind(t.id, next.round, next.slot, winner).run()
  const row = await db.prepare('SELECT * FROM tournament_matches WHERE tid = ? AND round = ? AND slot = ?').bind(t.id, next.round, next.slot).first<MatchRow>()
  if (row?.a && row.b && !row.table_code) await openMatch(db, t, next.round, next.slot, row.a, row.b, now)
}

/** Süresi geçen maçlar: yalnızca biri masaya geldiyse o, kimse gelmediyse tablodaki üst oyuncu hükmen geçer. İkisi de geldiyse oyun sürer. */
export async function sweep(db: D1Database, tid: string, now = Date.now()) {
  const t = await tournament(db, tid)
  if (t.status !== 'oynaniyor') return
  const late = (await db.prepare('SELECT * FROM tournament_matches WHERE tid = ? AND winner IS NULL AND a IS NOT NULL AND b IS NOT NULL AND deadline < ? ORDER BY round, slot').bind(tid, now).all<MatchRow>()).results
  for (const m of late) {
    const came = m.joined.split(',').filter(Boolean)
    if (came.length === 2) continue
    await decide(db, t, m, came.length === 1 ? came[0] : m.a!, 'hukmen', now)
  }
}

export async function viewTournament(db: D1Database, tid: string, now = Date.now()) {
  await schema(db)
  await sweep(db, tid, now)
  const t = await tournament(db, tid)
  const [players, matches] = await Promise.all([
    db.prepare('SELECT tp.player_id AS id, tp.name, p.avatar FROM tournament_players tp LEFT JOIN players p ON p.id = tp.player_id WHERE tid = ? ORDER BY tp.at').bind(tid).all<{ id: string; name: string; avatar: string | null }>(),
    db.prepare('SELECT round, slot, a, b, winner, how, table_code AS code, deadline FROM tournament_matches WHERE tid = ? ORDER BY round, slot').bind(tid).all<Omit<MatchRow, 'tid' | 'joined' | 'table_code'> & { code: string | null }>(),
  ])
  return { ...t, players: players.results, matches: matches.results }
}

export async function listTournaments(db: D1Database, game?: string) {
  await schema(db)
  const sql = `SELECT t.*, (SELECT COUNT(*) FROM tournament_players tp WHERE tp.tid = t.id) AS joined FROM tournaments t ${game ? 'WHERE t.game = ?' : ''} ORDER BY CASE t.status WHEN 'kayit' THEN 0 WHEN 'oynaniyor' THEN 1 ELSE 2 END, t.created_at DESC LIMIT 40`
  return (await (game ? db.prepare(sql).bind(game) : db.prepare(sql)).all<TournamentRow & { joined: number }>()).results
}

/** Masa açılırken: bu masa bir turnuva maçı mı, kimler oturabilir? */
export async function tournamentTable(db: D1Database, game: string, code: string) {
  await schema(db)
  const row = await db.prepare('SELECT m.*, t.game FROM tournament_matches m JOIN tournaments t ON t.id = m.tid WHERE m.table_code = ?').bind(code).first<MatchRow & { game: string }>()
  if (!row || row.game !== game || !row.a || !row.b) return null
  return { tid: row.tid, seats: [row.a, row.b] as [string, string] }
}

export async function markJoined(db: D1Database, code: string, playerId: string) {
  await schema(db)
  await db.prepare("UPDATE tournament_matches SET joined = CASE WHEN joined = '' THEN ? WHEN instr(joined, ?) > 0 THEN joined ELSE joined || ',' || ? END WHERE table_code = ? AND winner IS NULL")
    .bind(playerId, playerId, playerId, code).run()
}

/** Turnuva masasında oyun bitti: kazanan bir sonraki tura geçer. */
export async function reportTournament(db: D1Database, code: string, winner: string, now = Date.now()) {
  await schema(db)
  const m = await db.prepare('SELECT * FROM tournament_matches WHERE table_code = ? AND winner IS NULL').bind(code).first<MatchRow>()
  if (!m || (winner !== m.a && winner !== m.b)) return
  await decide(db, await tournament(db, m.tid), m, winner, 'oyun', now)
}
