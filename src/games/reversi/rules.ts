import { rule, type GameModule, type Level, type Random, type Result } from '../core/types'
import { bestMove, WIN, type SearchSpec } from '../core/search'

/** Reversi (Othello): 8x8. Rakip taşlarını kendi iki taşının arasına alarak çevir. Oynayamayan pas geçer. */
export interface ReversiState { board: number[]; turn: number; last: number | null; passed: boolean; result: Result | null }
export type ReversiAction = { t: 'place'; sq: number }

const DIRS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]]
/** Köşeler değerli, köşe yanları tehlikeli. */
const WEIGHTS = [
  100, -20, 10, 5, 5, 10, -20, 100, -20, -50, -2, -2, -2, -2, -50, -20, 10, -2, 1, 1, 1, 1, -2, 10, 5, -2, 1, 0, 0, 1, -2, 5,
  5, -2, 1, 0, 0, 1, -2, 5, 10, -2, 1, 1, 1, 1, -2, 10, -20, -50, -2, -2, -2, -2, -50, -20, 100, -20, 10, 5, 5, 10, -20, 100,
]

export function flips(board: number[], sq: number, side: number): number[] {
  if (board[sq] !== -1) return []
  const r0 = Math.floor(sq / 8), c0 = sq % 8
  const out: number[] = []
  for (const [dr, dc] of DIRS) {
    const line: number[] = []
    let r = r0 + dr, c = c0 + dc
    while (r >= 0 && r < 8 && c >= 0 && c < 8 && board[r * 8 + c] === 1 - side) { line.push(r * 8 + c); r += dr; c += dc }
    if (line.length && r >= 0 && r < 8 && c >= 0 && c < 8 && board[r * 8 + c] === side) out.push(...line)
  }
  return out
}
export const legal = (board: number[], side: number) => board.flatMap((_, sq) => (flips(board, sq, side).length ? [sq] : []))

function finish(board: number[]): Result {
  const a = board.filter((v) => v === 0).length, b = board.filter((v) => v === 1).length
  return { winners: a === b ? [] : [a > b ? 0 : 1], scores: [a, b], reason: 'Tahtada hamle kalmadı' }
}

function place(s: ReversiState, sq: number): ReversiState {
  const turned = flips(s.board, sq, s.turn)
  rule(turned.length > 0, 'Buraya taş konamaz.')
  const board = [...s.board]
  board[sq] = s.turn
  for (const i of turned) board[i] = s.turn
  const other = 1 - s.turn
  if (legal(board, other).length) return { board, turn: other, last: sq, passed: false, result: null }
  if (legal(board, s.turn).length) return { board, turn: s.turn, last: sq, passed: true, result: null }
  return { board, turn: other, last: sq, passed: false, result: finish(board) }
}

function evaluate(s: ReversiState): number {
  const me = s.turn
  if (s.result) return s.result.winners.length ? (s.result.winners[0] === me ? WIN : -WIN) : 0
  let score = 0
  s.board.forEach((v, i) => { if (v === me) score += WEIGHTS[i]; else if (v === 1 - me) score -= WEIGHTS[i] })
  score += 5 * (legal(s.board, me).length - legal(s.board, 1 - me).length)
  return score
}

const spec: SearchSpec<ReversiState, number> = {
  moves: (s) => legal(s.board, s.turn), play: place, evaluate, over: (s) => Boolean(s.result),
  sameSide: (a, b) => a.turn === b.turn,
  order: (_s, moves) => [...moves].sort((x, y) => WEIGHTS[y] - WEIGHTS[x]),
}
const DEPTH: Record<Level, number> = { kolay: 1, orta: 2, zor: 4 }

export const reversi: GameModule<ReversiState, ReversiAction> = {
  id: 'reversi',
  players: [2],
  create() {
    const board = Array(64).fill(-1)
    board[27] = 1; board[36] = 1; board[28] = 0; board[35] = 0
    return { board, turn: 0, last: null, passed: false, result: null }
  },
  turn: (s) => (s.result ? -1 : s.turn),
  apply(s, seat, action) {
    rule(!s.result, 'Oyun bitti.')
    rule(seat === s.turn, 'Sıra sende değil.')
    return place(s, action.sq)
  },
  view: (s) => ({ ...s, legal: s.result ? [] : legal(s.board, s.turn), counts: [s.board.filter((v) => v === 0).length, s.board.filter((v) => v === 1).length] }),
  result: (s) => s.result,
  bot(s, _seat, level, random: Random) {
    if (level === 'kolay') { const moves = legal(s.board, s.turn); return { t: 'place', sq: moves[Math.floor(random() * moves.length)] } }
    return { t: 'place', sq: bestMove(spec, s, DEPTH[level], random) }
  },
  parse(raw) {
    const a = raw as Partial<{ t: string; sq: number }>
    rule(a?.t === 'place' && Number.isInteger(a.sq) && a.sq! >= 0 && a.sq! < 64, 'Geçersiz hamle.')
    return { t: 'place', sq: a!.sq! }
  },
}
