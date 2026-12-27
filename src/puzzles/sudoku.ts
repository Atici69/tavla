import { seeded, shuffle, type Random } from '../games/core/types'

/** Sudoku: tek çözümlü bulmaca üretimi ve çözüm denetimi. Günün bulmacası tarihten türetilen tohumla herkese aynıdır. */
export type SudokuLevel = 'kolay' | 'orta' | 'zor'
/** Bırakılacak ipucu sayısı (yaklaşık). */
export const CLUES: Record<SudokuLevel, number> = { kolay: 40, orta: 32, zor: 26 }

const row = (i: number) => Math.floor(i / 9)
const col = (i: number) => i % 9
const box = (i: number) => Math.floor(row(i) / 3) * 3 + Math.floor(col(i) / 3)
const PEERS: number[][] = Array.from({ length: 81 }, (_, i) =>
  Array.from({ length: 81 }, (_, j) => j).filter((j) => j !== i && (row(j) === row(i) || col(j) === col(i) || box(j) === box(i))))

export const canPlace = (grid: number[], i: number, v: number) => PEERS[i].every((j) => grid[j] !== v)

/** Çözüm sayısını en fazla `limit`e kadar sayar (tek çözüm denetimi için 2 yeter). */
export function countSolutions(grid: number[], limit = 2): number {
  const g = [...grid]
  let count = 0
  const solve = (): boolean => {
    let best = -1, options: number[] = []
    for (let i = 0; i < 81; i += 1) {
      if (g[i]) continue
      const opts = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((v) => canPlace(g, i, v))
      if (!opts.length) return false
      if (best < 0 || opts.length < options.length) { best = i; options = opts; if (opts.length === 1) break }
    }
    if (best < 0) { count += 1; return count >= limit }
    for (const v of options) { g[best] = v; if (solve()) return true; g[best] = 0 }
    return false
  }
  solve()
  return count
}

function fill(random: Random): number[] {
  const g = Array(81).fill(0)
  const go = (i: number): boolean => {
    if (i === 81) return true
    for (const v of shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9], random)) { if (canPlace(g, i, v)) { g[i] = v; if (go(i + 1)) return true; g[i] = 0 } }
    return false
  }
  go(0)
  return g
}

export interface Sudoku { puzzle: number[]; solution: number[] }

export function generate(random: Random, level: SudokuLevel): Sudoku {
  const solution = fill(random)
  const puzzle = [...solution]
  let clues = 81
  for (const i of shuffle(Array.from({ length: 81 }, (_, k) => k), random)) {
    if (clues <= CLUES[level]) break
    const keep = puzzle[i]
    puzzle[i] = 0
    if (countSolutions(puzzle) !== 1) puzzle[i] = keep
    else clues -= 1
  }
  return { puzzle, solution }
}

/** Günün tohumu: tarih ve zorluk; aynı gün herkes aynı bulmacayı alır. */
export function daySeed(day: string, salt: string): number {
  let h = 2166136261
  for (const ch of `${day}:${salt}`) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0 }
  return h
}
export const daily = (day: string, level: SudokuLevel) => generate(seeded(daySeed(day, `sudoku-${level}`)), level)

/** Oyuncunun çözümü doğru mu: verilen ipuçlarına uyuyor ve her satır, sütun, kutu 1-9 içeriyor. */
export function isSolved(puzzle: number[], answer: number[]): boolean {
  if (answer.length !== 81 || answer.some((v) => !Number.isInteger(v) || v < 1 || v > 9)) return false
  if (puzzle.some((v, i) => v !== 0 && answer[i] !== v)) return false
  return answer.every((v, i) => PEERS[i].every((j) => answer[j] !== v))
}
