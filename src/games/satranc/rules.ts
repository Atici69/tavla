import { rule, type GameModule, type Level, type Random, type Result } from '../core/types'
import { bestMove, WIN, type SearchSpec } from '../core/search'

/**
 * Satranç: bütün kurallar (rok, geçerken alma, terfi, şah, mat, pat, 50 hamle, üç kez tekrar, yetersiz taş).
 * Kare: sıra*8 + sütun; a1 = 0, h8 = 63. Beyaz (0) büyük harf, siyah (1) küçük harf: P N B R Q K.
 */
export interface ChessMove { from: number; to: number; promo?: 'q' | 'r' | 'b' | 'n' }
export interface ChessState {
  board: string[]; turn: number; castle: string; ep: number; half: number; full: number
  seen: Record<string, number>; last: ChessMove | null; captured: string[]; result: Result | null
}
export type ChessAction = { t: 'move' } & ChessMove

const FILE = (i: number) => i % 8
const RANK = (i: number) => Math.floor(i / 8)
const white = (p: string) => p !== '' && p === p.toUpperCase()
const sideOf = (p: string) => (p === '' ? -1 : white(p) ? 0 : 1)
const KNIGHT = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]]
const KING = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]]
const ROOK = [[1, 0], [-1, 0], [0, 1], [0, -1]]
const BISHOP = [[1, 1], [1, -1], [-1, 1], [-1, -1]]
const MOVE_LIMIT = 200
export const VALUE: Record<string, number> = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 }
export const name = (i: number) => 'abcdefgh'[FILE(i)] + (RANK(i) + 1)

function at(r: number, f: number) { return r >= 0 && r < 8 && f >= 0 && f < 8 ? r * 8 + f : -1 }

/** sq karesi, by tarafından saldırı altında mı. */
export function attacked(board: string[], sq: number, by: number): boolean {
  const r = RANK(sq), f = FILE(sq)
  const own = (p: string, t: string) => p !== '' && sideOf(p) === by && p.toLowerCase() === t
  const pr = by === 0 ? r - 1 : r + 1
  for (const df of [-1, 1]) { const i = at(pr, f + df); if (i >= 0 && own(board[i], 'p')) return true }
  for (const [dr, df] of KNIGHT) { const i = at(r + dr, f + df); if (i >= 0 && own(board[i], 'n')) return true }
  for (const [dr, df] of KING) { const i = at(r + dr, f + df); if (i >= 0 && own(board[i], 'k')) return true }
  for (const [dirs, kinds] of [[ROOK, 'rq'], [BISHOP, 'bq']] as const) {
    for (const [dr, df] of dirs) {
      let rr = r + dr, ff = f + df
      while (at(rr, ff) >= 0) {
        const p = board[at(rr, ff)]
        if (p !== '') { if (sideOf(p) === by && kinds.includes(p.toLowerCase())) return true; break }
        rr += dr; ff += df
      }
    }
  }
  return false
}
const kingOf = (board: string[], side: number) => board.indexOf(side === 0 ? 'K' : 'k')
export const inCheck = (s: ChessState, side = s.turn) => attacked(s.board, kingOf(s.board, side), 1 - side)

function pseudo(s: ChessState): ChessMove[] {
  const out: ChessMove[] = []
  const me = s.turn
  s.board.forEach((p, i) => {
    if (sideOf(p) !== me) return
    const r = RANK(i), f = FILE(i), t = p.toLowerCase()
    if (t === 'p') {
      const dir = me === 0 ? 1 : -1, start = me === 0 ? 1 : 6, last = me === 0 ? 7 : 0
      const add = (to: number) => { if (RANK(to) === last) for (const promo of ['q', 'r', 'b', 'n'] as const) out.push({ from: i, to, promo }); else out.push({ from: i, to }) }
      const one = at(r + dir, f)
      if (one >= 0 && s.board[one] === '') {
        add(one)
        const two = at(r + 2 * dir, f)
        if (r === start && s.board[two] === '') out.push({ from: i, to: two })
      }
      for (const df of [-1, 1]) {
        const c = at(r + dir, f + df)
        if (c < 0) continue
        if ((s.board[c] !== '' && sideOf(s.board[c]) !== me) || c === s.ep) add(c)
      }
      return
    }
    if (t === 'n' || t === 'k') {
      for (const [dr, df] of t === 'n' ? KNIGHT : KING) { const to = at(r + dr, f + df); if (to >= 0 && sideOf(s.board[to]) !== me) out.push({ from: i, to }) }
      if (t === 'k') {
        const home = me === 0 ? 4 : 60
        if (i === home && !attacked(s.board, i, 1 - me)) {
          const [k, q] = me === 0 ? ['K', 'Q'] : ['k', 'q']
          if (s.castle.includes(k) && s.board[i + 1] === '' && s.board[i + 2] === '' && !attacked(s.board, i + 1, 1 - me) && !attacked(s.board, i + 2, 1 - me)) out.push({ from: i, to: i + 2 })
          if (s.castle.includes(q) && s.board[i - 1] === '' && s.board[i - 2] === '' && s.board[i - 3] === '' && !attacked(s.board, i - 1, 1 - me) && !attacked(s.board, i - 2, 1 - me)) out.push({ from: i, to: i - 2 })
        }
      }
      return
    }
    const dirs = t === 'r' ? ROOK : t === 'b' ? BISHOP : [...ROOK, ...BISHOP]
    for (const [dr, df] of dirs) {
      let rr = r + dr, ff = f + df
      while (at(rr, ff) >= 0) {
        const to = at(rr, ff)
        if (s.board[to] === '') out.push({ from: i, to })
        else { if (sideOf(s.board[to]) !== me) out.push({ from: i, to }); break }
        rr += dr; ff += df
      }
    }
  })
  return out
}

function make(s: ChessState, m: ChessMove): ChessState {
  const board = [...s.board]
  const p = board[m.from]
  const t = p.toLowerCase()
  let captured = board[m.to]
  board[m.to] = m.promo ? (s.turn === 0 ? m.promo.toUpperCase() : m.promo) : p
  board[m.from] = ''
  if (t === 'p' && m.to === s.ep) { const victim = m.to + (s.turn === 0 ? -8 : 8); captured = board[victim]; board[victim] = '' }
  if (t === 'k' && Math.abs(m.to - m.from) === 2) {
    const [rookFrom, rookTo] = m.to > m.from ? [m.from + 3, m.from + 1] : [m.from - 4, m.from - 1]
    board[rookTo] = board[rookFrom]; board[rookFrom] = ''
  }
  let castle = s.castle
  const strip = (chars: string) => { for (const c of chars) castle = castle.replace(c, '') }
  if (p === 'K') strip('KQ'); if (p === 'k') strip('kq')
  for (const [sq, c] of [[0, 'Q'], [7, 'K'], [56, 'q'], [63, 'k']] as const) if (m.from === sq || m.to === sq) strip(c)
  const ep = t === 'p' && Math.abs(m.to - m.from) === 16 ? (m.from + m.to) / 2 : -1
  return {
    ...s, board, castle, ep, turn: 1 - s.turn, half: t === 'p' || captured ? 0 : s.half + 1, full: s.full + (s.turn === 1 ? 1 : 0),
    last: m, captured: captured ? [...s.captured, captured] : s.captured, result: null,
  }
}

export function legalMoves(s: ChessState): ChessMove[] {
  return pseudo(s).filter((m) => { const n = make(s, m); return !attacked(n.board, kingOf(n.board, s.turn), n.turn) })
}

const keyOf = (s: ChessState) => `${s.board.map((p) => p || '.').join('')}${s.turn}${s.castle}${s.ep}`

function insufficient(board: string[]): boolean {
  const rest = board.filter((p) => p !== '' && p.toLowerCase() !== 'k').map((p) => p.toLowerCase())
  return rest.length === 0 || (rest.length === 1 && (rest[0] === 'b' || rest[0] === 'n'))
}

function judge(s: ChessState): Result | null {
  const material = (side: number) => s.board.reduce((sum, p) => (sideOf(p) === side ? sum + VALUE[p.toLowerCase()] : sum), 0)
  const scores = [material(0), material(1)]
  if (legalMoves(s).length === 0) return inCheck(s) ? { winners: [1 - s.turn], scores, reason: 'Şah mat' } : { winners: [], scores, reason: 'Pat' }
  if (s.half >= 100) return { winners: [], scores, reason: '50 hamle kuralı' }
  if ((s.seen[keyOf(s)] ?? 0) >= 3) return { winners: [], scores, reason: 'Üç kez aynı konum' }
  if (insufficient(s.board)) return { winners: [], scores, reason: 'Mat edecek taş kalmadı' }
  if (s.full > MOVE_LIMIT) return { winners: [], scores, reason: 'Hamle sınırı' }
  return null
}

function play(s: ChessState, m: ChessMove, track = true): ChessState {
  const next = make(s, m)
  if (track) { const key = keyOf(next); next.seen = { ...s.seen, [key]: (s.seen[key] ?? 0) + 1 } }
  return { ...next, result: judge(next) }
}

/** Basit konum tabloları: merkez piyon ve atlar ödüllü. */
const CENTER = (i: number) => 3.5 - Math.max(Math.abs(FILE(i) - 3.5), Math.abs(RANK(i) - 3.5))
function evaluate(s: ChessState): number {
  if (s.result) return s.result.winners.length ? (s.result.winners[0] === s.turn ? WIN : -WIN) : 0
  let score = 0
  s.board.forEach((p, i) => {
    if (!p) return
    const t = p.toLowerCase()
    const side = sideOf(p)
    let v = VALUE[t]
    if (t === 'n' || t === 'b') v += CENTER(i) * 8
    if (t === 'p') v += (side === 0 ? RANK(i) - 1 : 6 - RANK(i)) * 6 + (FILE(i) >= 2 && FILE(i) <= 5 ? CENTER(i) * 4 : 0)
    if (t === 'q') v += CENTER(i) * 2
    score += side === s.turn ? v : -v
  })
  return score
}

const spec: SearchSpec<ChessState, ChessMove> = {
  moves: legalMoves,
  play: (s, m) => play(s, m, false),
  evaluate, over: (s) => Boolean(s.result),
  order: (s, moves) => [...moves].sort((a, b) => (VALUE[s.board[b.to].toLowerCase()] ?? 0) - (VALUE[s.board[a.to].toLowerCase()] ?? 0) + (b.promo ? 800 : 0) - (a.promo ? 800 : 0)),
}
const DEPTH: Record<Level, number> = { kolay: 1, orta: 2, zor: 3 }

export function initial(): string[] {
  const back = 'RNBQKBNR'
  const board = Array(64).fill('')
  for (let f = 0; f < 8; f += 1) { board[f] = back[f]; board[8 + f] = 'P'; board[48 + f] = 'p'; board[56 + f] = back[f].toLowerCase() }
  return board
}

export const satranc: GameModule<ChessState, ChessAction> = {
  id: 'satranc',
  players: [2],
  create: () => ({ board: initial(), turn: 0, castle: 'KQkq', ep: -1, half: 0, full: 1, seen: {}, last: null, captured: [], result: null }),
  turn: (s) => (s.result ? -1 : s.turn),
  apply(s, seat, action) {
    rule(!s.result, 'Oyun bitti.')
    rule(seat === s.turn, 'Sıra sende değil.')
    const move = legalMoves(s).find((m) => m.from === action.from && m.to === action.to && (m.promo ?? 'q') === (action.promo ?? 'q'))
    rule(move, inCheck(s) ? 'Şahın tehdit altında; bu hamle şahı kurtarmıyor.' : 'Bu hamle kurala uygun değil.')
    return play(s, move!)
  },
  view(s) {
    const { seen: _seen, ...rest } = s
    return { ...rest, check: !s.result && inCheck(s), legal: s.result ? [] : legalMoves(s).map((m) => `${m.from}-${m.to}${m.promo ?? ''}`) }
  },
  result: (s) => s.result,
  bot(s, _seat, level, random: Random) {
    const m = bestMove(spec, s, DEPTH[level], random, level === 'kolay' ? 120 : 6)
    return { t: 'move', ...m }
  },
  parse(raw) {
    const a = raw as Partial<{ t: string; from: number; to: number; promo: string }>
    rule(a?.t === 'move' && Number.isInteger(a.from) && Number.isInteger(a.to) && a.from! >= 0 && a.from! < 64 && a.to! >= 0 && a.to! < 64, 'Geçersiz hamle.')
    rule(a!.promo === undefined || ['q', 'r', 'b', 'n'].includes(a!.promo), 'Geçersiz terfi.')
    return { t: 'move', from: a!.from!, to: a!.to!, promo: a!.promo as ChessMove['promo'] }
  },
}
