import type { Random } from './types'

/**
 * Alfa-beta aramalı minimax (negamax). İki kişilik, sıra tabanlı oyunların botları kullanır.
 * evaluate: sırası gelen oyuncu açısından puan (büyük = iyi). Bitmiş durumda ±WIN döndürülmeli.
 */
export const WIN = 1_000_000

export interface SearchSpec<S, M> {
  moves(state: S): M[]
  play(state: S, move: M): S
  evaluate(state: S): number
  /** Oyun bitti mi (bittiyse evaluate kesin sonucu verir). */
  over(state: S): boolean
  /** Hamle sırası iyileştirmesi (ör. önce taş alan hamleler). */
  order?(state: S, moves: M[]): M[]
  /** Hamleden sonra sıra aynı oyuncuda kalabilir (reversi'de rakip pas). */
  sameSide?(before: S, after: S): boolean
}

export function negamax<S, M>(spec: SearchSpec<S, M>, state: S, depth: number, alpha: number, beta: number): number {
  if (depth === 0 || spec.over(state)) return spec.evaluate(state)
  let moves = spec.moves(state)
  if (!moves.length) return spec.evaluate(state)
  if (spec.order) moves = spec.order(state, moves)
  let best = -Infinity
  for (const m of moves) {
    const next = spec.play(state, m)
    const same = spec.sameSide?.(state, next) ?? false
    const score = same ? negamax(spec, next, depth - 1, alpha, beta) : -negamax(spec, next, depth - 1, -beta, -alpha)
    if (score > best) best = score
    if (best > alpha) alpha = best
    if (alpha >= beta) break
  }
  return best
}

/** En iyi hamleyi seçer; eşit puanlılar arasından rastgele seçerek botun hep aynı oynamasını önler. */
export function bestMove<S, M>(spec: SearchSpec<S, M>, state: S, depth: number, random: Random, noise = 0): M {
  let moves = spec.moves(state)
  if (spec.order) moves = spec.order(state, moves)
  let best: M[] = []
  let bestScore = -Infinity
  for (const m of moves) {
    const next = spec.play(state, m)
    const same = spec.sameSide?.(state, next) ?? false
    const raw = depth <= 1 ? (same ? spec.evaluate(next) : -spec.evaluate(next)) : same ? negamax(spec, next, depth - 1, -Infinity, Infinity) : -negamax(spec, next, depth - 1, -Infinity, Infinity)
    const score = raw + (noise ? (random() - 0.5) * noise : 0)
    if (score > bestScore + 1e-9) { bestScore = score; best = [m] }
    else if (Math.abs(score - bestScore) <= 1e-9) best.push(m)
  }
  return best[Math.floor(random() * best.length)]
}
