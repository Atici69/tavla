import { daily, isSolved, type SudokuLevel, daySeed } from '../src/puzzles/sudoku'
import { normalize, score, validGuess, WORDS } from '../src/puzzles/words'
import { playerFromSession, recordMatch } from './platform/players'
import { ensureSchema } from './platform/db'
import { readCookies, SESSION_COOKIE } from './platform/routes'

/**
 * Günlük bulmacalar: Sudoku (3 zorluk) ve Kelime Bul. Günün bulmacası İstanbul saatine göre değişir ve herkese aynıdır.
 * Kelime Bul'un cevabı sunucuda kalır; tahminler sunucuda puanlanır, sonuç sunucuda yeniden doğrulanıp kaydedilir.
 */
export interface PuzzlesEnv { DB?: D1Database }

const LEVELS: SudokuLevel[] = ['kolay', 'orta', 'zor']
export const MAX_GUESSES = 6

/** İstanbul'a göre bugünün tarihi (UTC+3, yaz saati yok). */
export const today = (now = Date.now()) => new Date(now + 3 * 3_600_000).toISOString().slice(0, 10)
const shift = (day: string, by: number) => new Date(Date.parse(`${day}T00:00:00Z`) + by * 86_400_000).toISOString().slice(0, 10)

export const wordOf = (day: string) => WORDS[daySeed(day, 'kelime') % WORDS.length]

/** Kesintisiz gün serisi: bugün ya da dün çözülmüşse oradan geriye sayar. */
export function streakFrom(days: string[], day: string): number {
  const set = new Set(days)
  let cursor = set.has(day) ? day : shift(day, -1)
  let count = 0
  while (set.has(cursor)) { count += 1; cursor = shift(cursor, -1) }
  return count
}

const sudokuCache = new Map<string, ReturnType<typeof daily>>()
function sudokuOf(day: string, level: SudokuLevel) {
  const key = `${day}:${level}`
  let s = sudokuCache.get(key)
  if (!s) { if (sudokuCache.size > 12) sudokuCache.clear(); s = daily(day, level); sudokuCache.set(key, s) }
  return s
}

async function solvedDays(db: D1Database, playerId: string, game: 'sudoku' | 'kelime') {
  const rows = await db.prepare("SELECT m.id FROM match_players mp JOIN matches m ON m.id = mp.match_id WHERE mp.player_id = ? AND m.game = ? AND mp.outcome = 'win' ORDER BY mp.ended_at DESC LIMIT 400")
    .bind(playerId, game).all<{ id: string }>()
  return rows.results.map((r) => r.id.split(':')[1])
}

const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })

export async function puzzlesFetch(request: Request, env: PuzzlesEnv, now = Date.now()): Promise<Response | null> {
  const url = new URL(request.url)
  if (!url.pathname.startsWith('/api/bulmaca/')) return null
  const path = url.pathname.slice('/api/bulmaca/'.length)
  const day = today(now)

  if (path === 'gun' && request.method === 'GET') {
    const sudoku = Object.fromEntries(LEVELS.map((l) => [l, sudokuOf(day, l).puzzle]))
    let streak: { sudoku: number; kelime: number; done: string[] } | null = null
    if (env.DB) {
      const me = await playerFromSession(env.DB, readCookies(request)[SESSION_COOKIE])
      if (me) {
        await ensureSchema(env.DB)
        const [s, k, done] = await Promise.all([
          solvedDays(env.DB, me.id, 'sudoku'), solvedDays(env.DB, me.id, 'kelime'),
          env.DB.prepare('SELECT match_id FROM match_players WHERE player_id = ? AND (match_id LIKE ? OR match_id LIKE ?)').bind(me.id, `sudoku:${day}:%`, `kelime:${day}:%`).all<{ match_id: string }>(),
        ])
        streak = { sudoku: streakFrom(s, day), kelime: streakFrom(k, day), done: done.results.map((r) => r.match_id.split(':').slice(0, 3).join(':')) }
      }
    }
    return json({ day, sudoku, kelime: { length: 5, tries: MAX_GUESSES }, streak })
  }

  if (path === 'kelime/tahmin' && request.method === 'POST') {
    const body = await request.json<{ guess?: string }>().catch(() => ({} as { guess?: string }))
    if (!validGuess(String(body.guess ?? ''))) return json({ error: 'Tahmin 5 harfli olmalı.' }, 400)
    return json({ score: score(String(body.guess), wordOf(day)) })
  }

  if (!env.DB) return json({ error: 'Platform veritabanı bağlı değil.' }, 503)
  const me = await playerFromSession(env.DB, readCookies(request)[SESSION_COOKIE])

  if (path === 'sudoku' && request.method === 'POST') {
    if (!me) return json({ error: 'Sonucun kaydedilmesi için önce oyuncu olarak gir.' }, 401)
    const body = await request.json<{ level?: string; answer?: number[]; seconds?: number }>().catch(() => ({} as { level?: string; answer?: number[]; seconds?: number }))
    const level = LEVELS.find((l) => l === body.level)
    if (!level || !Array.isArray(body.answer)) return json({ error: 'Eksik bilgi.' }, 400)
    if (!isSolved(sudokuOf(day, level).puzzle, body.answer)) return json({ error: 'Çözüm doğru değil.' }, 400)
    const seconds = Math.max(1, Math.min(86_400, Math.round(Number(body.seconds) || 0)))
    await recordMatch(env.DB, { id: `sudoku:${day}:${level}:${me.id}`, game: 'sudoku', code: level, seats: [{ okeyToken: '', playerId: me.id, seat: 0, outcome: 'win', score: seconds }], detail: { day, level, seconds } }, now)
    return json({ ok: true, streak: streakFrom(await solvedDays(env.DB, me.id, 'sudoku'), day) })
  }

  if (path === 'kelime/bitir' && request.method === 'POST') {
    if (!me) return json({ error: 'Sonucun kaydedilmesi için önce oyuncu olarak gir.' }, 401)
    const body = await request.json<{ guesses?: string[] }>().catch(() => ({} as { guesses?: string[] }))
    const guesses = (Array.isArray(body.guesses) ? body.guesses : []).map((g) => normalize(String(g))).filter((g) => validGuess(g)).slice(0, MAX_GUESSES)
    const answer = wordOf(day)
    const hit = guesses.indexOf(answer)
    if (hit < 0 && guesses.length < MAX_GUESSES) return json({ error: 'Oyun henüz bitmedi.' }, 400)
    const won = hit >= 0
    await recordMatch(env.DB, { id: `kelime:${day}:${me.id}`, game: 'kelime', code: 'gunluk', seats: [{ okeyToken: '', playerId: me.id, seat: 0, outcome: won ? 'win' : 'loss', score: won ? hit + 1 : MAX_GUESSES + 1 }], detail: { day, tries: won ? hit + 1 : null } }, now)
    return json({ ok: true, won, answer, streak: streakFrom(await solvedDays(env.DB, me.id, 'kelime'), day) })
  }
  return json({ error: 'Bulunamadı.' }, 404)
}
