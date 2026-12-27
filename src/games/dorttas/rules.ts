import { rule, type GameModule, type Level, type Random, type Result } from '../core/types'
import { bestMove, WIN, type SearchSpec } from '../core/search'

/** Dört Taş: 7 sütun, 6 satır. Taşını sütuna bırak; yatay, dikey ya da çapraz 4 taşı ilk dizen kazanır. */
export const COLS = 7
export const ROWS = 6
export interface DortState { board: number[]; turn: number; last: number | null; result: Result | null }
export type DortAction = { t: 'drop'; col: number }

const at = (r: number, c: number) => r * COLS + c
const LINES: number[][] = (() => {
  const out: number[][] = []
  for (let r = 0; r < ROWS; r += 1) for (let c = 0; c < COLS; c += 1) {
    for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
      const cells = [0, 1, 2, 3].map((k) => [r + dr * k, c + dc * k])
      if (cells.every(([rr, cc]) => rr >= 0 && rr < ROWS && cc >= 0 && cc < COLS)) out.push(cells.map(([rr, cc]) => at(rr, cc)))
    }
  }
  return out
})()

export const openCols = (s: DortState) => Array.from({ length: COLS }, (_, c) => c).filter((c) => s.board[at(0, c)] === -1)
export function winner(board: number[]): number | null {
  for (const line of LINES) { const v = board[line[0]]; if (v >= 0 && line.every((i) => board[i] === v)) return v }
  return null
}

function drop(s: DortState, col: number): DortState {
  let row = ROWS - 1
  while (row >= 0 && s.board[at(row, col)] !== -1) row -= 1
  rule(row >= 0, 'Bu sütun dolu.')
  const board = [...s.board]
  board[at(row, col)] = s.turn
  const w = winner(board)
  const full = board.every((v) => v !== -1)
  const result = w !== null ? { winners: [w], scores: [w === 0 ? 1 : 0, w === 1 ? 1 : 0], reason: 'Dört taş dizildi' } : full ? { winners: [], scores: [0, 0], reason: 'Tahta doldu' } : null
  return { board, turn: 1 - s.turn, last: at(row, col), result }
}

/** Değerlendirme: açık dörtlüklerdeki taş sayısına göre (merkez sütun ödüllü). */
function evaluate(s: DortState): number {
  if (s.result) return s.result.winners.length ? (s.result.winners[0] === s.turn ? WIN : -WIN) : 0
  let score = 0
  for (const line of LINES) {
    const mine = line.filter((i) => s.board[i] === s.turn).length
    const theirs = line.filter((i) => s.board[i] === 1 - s.turn).length
    if (mine && theirs) continue
    score += [0, 1, 8, 60][mine] - [0, 1, 10, 80][theirs]
  }
  for (let r = 0; r < ROWS; r += 1) { const v = s.board[at(r, 3)]; if (v === s.turn) score += 4; else if (v === 1 - s.turn) score -= 4 }
  return score
}

const spec: SearchSpec<DortState, number> = {
  moves: openCols, play: drop, evaluate, over: (s) => Boolean(s.result),
  order: (_s, moves) => [...moves].sort((a, b) => Math.abs(a - 3) - Math.abs(b - 3)),
}
const DEPTH: Record<Level, number> = { kolay: 1, orta: 4, zor: 7 }

export const dorttas: GameModule<DortState, DortAction> = {
  id: 'dorttas',
  players: [2],
  create: () => ({ board: Array(COLS * ROWS).fill(-1), turn: 0, last: null, result: null }),
  turn: (s) => (s.result ? -1 : s.turn),
  apply(s, seat, action) {
    rule(!s.result, 'Oyun bitti.')
    rule(seat === s.turn, 'Sıra sende değil.')
    return drop(s, action.col)
  },
  view: (s) => ({ ...s, open: openCols(s) }),
  result: (s) => s.result,
  bot: (s, _seat, level, random: Random) => ({ t: 'drop', col: bestMove(spec, s, DEPTH[level], random, level === 'kolay' ? 40 : 0) }),
  parse(raw) {
    const a = raw as Partial<{ t: string; col: number }>
    rule(a?.t === 'drop' && Number.isInteger(a.col) && a.col! >= 0 && a.col! < COLS, 'Geçersiz hamle.')
    return { t: 'drop', col: a!.col! }
  },
}
