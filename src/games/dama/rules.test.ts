import { describe, expect, it } from 'vitest'
import { seeded } from '../core/types'
import { dama, legalMoves, type DamaState } from './rules'

const empty = (patch: Partial<DamaState> & { pieces: Record<number, number> }): DamaState => {
  const board = Array(64).fill(-1)
  for (const [sq, p] of Object.entries(patch.pieces)) board[Number(sq)] = p
  return { board, turn: patch.turn ?? 0, quiet: 0, moves: 0, last: null, result: null }
}
const sq = (r: number, c: number) => r * 8 + c

describe('türk daması', () => {
  it('başlangıçta 16şar taş; taş ileri ve yana gider, geri gitmez', () => {
    const s = dama.create(2, Math.random)
    expect(s.board.filter((p) => p === 0)).toHaveLength(16)
    const lone = empty({ pieces: { [sq(4, 4)]: 0, [sq(0, 0)]: 1 } })
    const targets = legalMoves(lone).map((m) => m.path[1]).sort((a, b) => a - b)
    expect(targets).toEqual([sq(3, 4), sq(4, 3), sq(4, 5)].sort((a, b) => a - b))
  })

  it('alma zorunludur ve en çok taş alan yol seçilir', () => {
    // Beyaz (4,4): yukarı alınca bir taş daha alabilir; yana alınca tek taş.
    const s = empty({ pieces: { [sq(4, 4)]: 0, [sq(3, 4)]: 1, [sq(1, 4)]: 1, [sq(4, 5)]: 1, [sq(7, 7)]: 1 } })
    const moves = legalMoves(s)
    expect(moves).toHaveLength(1)
    expect(moves[0].captured).toHaveLength(2)
    expect(() => dama.apply(s, 0, { t: 'move', path: [sq(4, 4), sq(4, 6)] }, Math.random)).toThrow('Alma zorunlu')
  })

  it('son sıraya ulaşan taş dama olur; dama uzaktan alır', () => {
    let s = empty({ pieces: { [sq(1, 2)]: 0, [sq(6, 6)]: 1 } })
    s = dama.apply(s, 0, { t: 'move', path: [sq(1, 2), sq(0, 2)] }, Math.random)
    expect(s.board[sq(0, 2)]).toBe(2)
    const king = empty({ pieces: { [sq(0, 0)]: 2, [sq(5, 0)]: 1, [sq(7, 7)]: 1 } })
    const caps = legalMoves(king)
    expect(caps.every((m) => m.captured[0] === sq(5, 0))).toBe(true)
    expect(caps.map((m) => m.path[1]).sort((a, b) => a - b)).toEqual([sq(6, 0), sq(7, 0)])
  })

  it('taşı kalmayan ya da oynayamayan kaybeder; birer dama kalırsa berabere', () => {
    const s = dama.apply(empty({ pieces: { [sq(4, 4)]: 0, [sq(3, 4)]: 1 } }), 0, { t: 'move', path: [sq(4, 4), sq(2, 4)] }, Math.random)
    expect(s.result?.winners).toEqual([0])
    const draw = dama.apply(empty({ pieces: { [sq(0, 0)]: 2, [sq(7, 7)]: 3 } }), 0, { t: 'move', path: [sq(0, 0), sq(0, 1)] }, Math.random)
    expect(draw.result?.winners).toEqual([])
  })

  it('zor bot kolay bota karşı kazanır', () => {
    let wins = 0
    for (let seed = 1; seed <= 3; seed += 1) {
      const random = seeded(seed)
      let s = dama.create(2, random)
      while (dama.turn(s) >= 0) s = dama.apply(s, s.turn, dama.bot(s, s.turn, s.turn === 0 ? 'zor' : 'kolay', random), random)
      if (s.result?.winners[0] === 0) wins += 1
    }
    expect(wins).toBeGreaterThanOrEqual(2)
  }, 60_000)
})
