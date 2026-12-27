import { describe, expect, it } from 'vitest'
import { seeded } from '../core/types'
import { flips, legal, reversi } from './rules'

describe('reversi', () => {
  it('başlangıçta siyahın 4 hamlesi var ve taşlar çevrilir', () => {
    const s = reversi.create(2, Math.random)
    expect(legal(s.board, 0).sort((a, b) => a - b)).toEqual([19, 26, 37, 44])
    const after = reversi.apply(s, 0, { t: 'place', sq: 19 }, Math.random)
    expect(after.board[27]).toBe(0)
    expect(after.turn).toBe(1)
  })
  it('çevirmeyen kareye taş konamaz', () => {
    const s = reversi.create(2, Math.random)
    expect(flips(s.board, 0, 0)).toEqual([])
    expect(() => reversi.apply(s, 0, { t: 'place', sq: 0 }, Math.random)).toThrow('konamaz')
  })
  it('rakip oynayamazsa sıra aynı oyuncuda kalır', () => {
    const board = Array(64).fill(-1)
    board[0] = 0; board[1] = 1 // siyah 2'ye koyunca beyazın taşı kalmaz
    const s = reversi.apply({ board, turn: 0, last: null, passed: false, result: null }, 0, { t: 'place', sq: 2 }, Math.random)
    expect(s.result?.winners).toEqual([0])
  })
  it('zor bot kolay bota karşı oyunların çoğunu kazanır', () => {
    let wins = 0
    for (let seed = 1; seed <= 5; seed += 1) {
      const random = seeded(seed)
      let s = reversi.create(2, random)
      while (reversi.turn(s) >= 0) s = reversi.apply(s, s.turn, reversi.bot(s, s.turn, s.turn === 0 ? 'zor' : 'kolay', random), random)
      if (s.result?.winners[0] === 0) wins += 1
    }
    expect(wins).toBeGreaterThanOrEqual(4)
  }, 30_000)
})
