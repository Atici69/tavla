import { rule, type GameModule, type Level, type Random, type Result } from '../core/types'
import { bestMove, WIN, type SearchSpec } from '../core/search'

/**
 * Türk daması: 8x8, her oyuncunun 16 taşı. Taşlar ileri ve yana birer kare gider, geri gitmez.
 * Alma zorunludur ve en çok taş alan yol seçilmelidir. Son sıraya ulaşan taş dama olur;
 * dama dört yönde istediği kadar gider ve uzaktan alır. Alınan taş hemen kalkar.
 * Kare: satır*8 + sütun; beyaz (0) aşağıdan yukarı (satır 0'a), siyah (1) yukarıdan aşağı oynar.
 * Taş: -1 boş, 0 beyaz taş, 1 siyah taş, 2 beyaz dama, 3 siyah dama.
 */
export interface DamaState { board: number[]; turn: number; quiet: number; moves: number; last: number[] | null; result: Result | null }
export interface DamaMove { path: number[]; captured: number[] }
export type DamaAction = { t: 'move'; path: number[] }

export const side = (p: number) => p % 2
export const isKing = (p: number) => p >= 2
const DIRS: [number, number][] = [[-1, 0], [1, 0], [0, -1], [0, 1]]
const inside = (r: number, c: number) => r >= 0 && r < 8 && c >= 0 && c < 8
const QUIET_LIMIT = 50
const MOVE_LIMIT = 300

function manDirs(s: number): [number, number][] { return [[s === 0 ? -1 : 1, 0], [0, -1], [0, 1]] }

/** Bir taşın bütün alma zincirleri (alınan taş anında kalkar; dama 180 derece geri dönemez). */
function captures(board: number[], from: number, piece: number): DamaMove[] {
  const out: DamaMove[] = []
  const s = side(piece)
  const walk = (b: number[], at: number, path: number[], taken: number[], back: [number, number] | null) => {
    let extended = false
    const r0 = Math.floor(at / 8), c0 = at % 8
    for (const [dr, dc] of isKing(piece) ? DIRS : manDirs(s)) {
      if (back && dr === -back[0] && dc === -back[1]) continue
      if (isKing(piece)) {
        let r = r0 + dr, c = c0 + dc
        while (inside(r, c) && b[r * 8 + c] === -1) { r += dr; c += dc }
        if (!inside(r, c) || b[r * 8 + c] === -1 || side(b[r * 8 + c]) === s) continue
        const victim = r * 8 + c
        r += dr; c += dc
        while (inside(r, c) && b[r * 8 + c] === -1) {
          const to = r * 8 + c
          const nb = [...b]; nb[at] = -1; nb[victim] = -1; nb[to] = piece
          extended = true
          walk(nb, to, [...path, to], [...taken, victim], [dr, dc])
          r += dr; c += dc
        }
      } else {
        const r1 = r0 + dr, c1 = c0 + dc, r2 = r0 + 2 * dr, c2 = c0 + 2 * dc
        if (!inside(r2, c2)) continue
        const mid = b[r1 * 8 + c1]
        if (mid === -1 || side(mid) === s || b[r2 * 8 + c2] !== -1) continue
        const victim = r1 * 8 + c1, to = r2 * 8 + c2
        const nb = [...b]; nb[at] = -1; nb[victim] = -1; nb[to] = piece
        extended = true
        walk(nb, to, [...path, to], [...taken, victim], null)
      }
    }
    if (!extended && taken.length) out.push({ path, captured: taken })
  }
  walk(board, from, [from], [], null)
  return out
}

function steps(board: number[], from: number, piece: number): DamaMove[] {
  const out: DamaMove[] = []
  const r0 = Math.floor(from / 8), c0 = from % 8
  for (const [dr, dc] of isKing(piece) ? DIRS : manDirs(side(piece))) {
    let r = r0 + dr, c = c0 + dc
    while (inside(r, c) && board[r * 8 + c] === -1) {
      out.push({ path: [from, r * 8 + c], captured: [] })
      if (!isKing(piece)) break
      r += dr; c += dc
    }
  }
  return out
}

/** Sıradaki oyuncunun yasal hamleleri: alma varsa yalnızca en çok taş alan yollar. */
export function legalMoves(s: DamaState): DamaMove[] {
  const caps: DamaMove[] = []
  s.board.forEach((p, i) => { if (p >= 0 && side(p) === s.turn) caps.push(...captures(s.board, i, p)) })
  if (caps.length) {
    const most = Math.max(...caps.map((m) => m.captured.length))
    return caps.filter((m) => m.captured.length === most)
  }
  const out: DamaMove[] = []
  s.board.forEach((p, i) => { if (p >= 0 && side(p) === s.turn) out.push(...steps(s.board, i, p)) })
  return out
}

function play(s: DamaState, m: DamaMove): DamaState {
  const board = [...s.board]
  const from = m.path[0], to = m.path[m.path.length - 1]
  let piece = board[from]
  board[from] = -1
  for (const c of m.captured) board[c] = -1
  const row = Math.floor(to / 8)
  if (!isKing(piece) && ((piece === 0 && row === 0) || (piece === 1 && row === 7))) piece += 2
  board[to] = piece
  const quiet = m.captured.length ? 0 : s.quiet + 1
  const next: DamaState = { board, turn: 1 - s.turn, quiet, moves: s.moves + 1, last: m.path, result: null }
  return { ...next, result: judge(next) }
}

function judge(s: DamaState): Result | null {
  const count = (sd: number) => s.board.filter((p) => p >= 0 && side(p) === sd).length
  const scores = [count(0), count(1)]
  if (scores[s.turn] === 0 || legalMoves(s).length === 0) return { winners: [1 - s.turn], scores, reason: scores[s.turn] === 0 ? 'Bütün taşlar alındı' : 'Hamle kalmadı' }
  const onlyKings = s.board.filter((p) => p >= 0).length === 2 && s.board.filter((p) => p >= 0).every(isKing)
  if (onlyKings) return { winners: [], scores, reason: 'Birer dama kaldı' }
  if (s.quiet >= QUIET_LIMIT) return { winners: [], scores, reason: `${QUIET_LIMIT} hamle boyunca taş alınmadı` }
  if (s.moves >= MOVE_LIMIT) return { winners: [], scores, reason: 'Hamle sınırı' }
  return null
}

function evaluate(s: DamaState): number {
  if (s.result) return s.result.winners.length ? (s.result.winners[0] === s.turn ? WIN : -WIN) : 0
  let score = 0
  s.board.forEach((p, i) => {
    if (p < 0) return
    const row = Math.floor(i / 8)
    const v = isKing(p) ? 320 : 100 + (side(p) === 0 ? 7 - row : row) * 4
    score += side(p) === s.turn ? v : -v
  })
  return score
}

const spec: SearchSpec<DamaState, DamaMove> = {
  moves: legalMoves, play, evaluate, over: (s) => Boolean(s.result),
  order: (_s, moves) => [...moves].sort((a, b) => b.captured.length - a.captured.length),
}
const DEPTH: Record<Level, number> = { kolay: 1, orta: 3, zor: 5 }

export function initialBoard(): number[] {
  const board = Array(64).fill(-1)
  for (let i = 8; i < 24; i += 1) board[i] = 1
  for (let i = 40; i < 56; i += 1) board[i] = 0
  return board
}

export const dama: GameModule<DamaState, DamaAction> = {
  id: 'dama',
  players: [2],
  create: () => ({ board: initialBoard(), turn: 0, quiet: 0, moves: 0, last: null, result: null }),
  turn: (s) => (s.result ? -1 : s.turn),
  apply(s, seat, action) {
    rule(!s.result, 'Oyun bitti.')
    rule(seat === s.turn, 'Sıra sende değil.')
    const legal = legalMoves(s)
    const move = legal.find((m) => m.path.length === action.path.length && m.path.every((v, i) => v === action.path[i]))
    if (!move) {
      const mustTake = legal[0]?.captured.length ?? 0
      rule(false, mustTake ? `Alma zorunlu: ${mustTake} taş alan bir yol seçmelisin.` : 'Bu hamle kurala uygun değil.')
    }
    return play(s, move!)
  },
  view: (s) => ({ ...s, legal: s.result ? [] : legalMoves(s).map((m) => m.path) }),
  result: (s) => s.result,
  bot(s, _seat, level, random: Random) {
    if (level === 'kolay') { const all = legalMoves(s); return { t: 'move', path: all[Math.floor(random() * all.length)].path } }
    return { t: 'move', path: bestMove(spec, s, DEPTH[level], random).path }
  },
  parse(raw) {
    const a = raw as Partial<{ t: string; path: number[] }>
    rule(a?.t === 'move' && Array.isArray(a.path) && a.path.length >= 2 && a.path.length <= 20 && a.path.every((v) => Number.isInteger(v) && v >= 0 && v < 64), 'Geçersiz hamle.')
    return { t: 'move', path: a!.path! }
  },
}
