import { describe, expect, it } from 'vitest'
import { seeded } from '../core/types'
import { dorttas, winner, COLS } from './rules'

const play = (cols: number[]) => cols.reduce((s, col) => dorttas.apply(s, s.turn, { t: 'drop', col }, Math.random), dorttas.create(2, Math.random))

describe('dört taş', () => {
  it('taş sütunun en altına düşer', () => {
    const s = play([3, 3])
    expect(s.board[5 * COLS + 3]).toBe(0)
    expect(s.board[4 * COLS + 3]).toBe(1)
  })
  it('dikey, yatay ve çapraz dörtlü kazanır', () => {
    expect(play([0, 1, 0, 1, 0, 1, 0]).result?.winners).toEqual([0])
    expect(play([0, 0, 1, 1, 2, 2, 3]).result?.winners).toEqual([0])
    expect(winner([...Array(42)].map((_, i) => ([35, 29, 23, 17].includes(i) ? 1 : -1)))).toBe(1)
  })
  it('dolu sütuna taş atılamaz', () => {
    const s = play([0, 0, 0, 0, 0, 0])
    expect(() => dorttas.apply(s, s.turn, { t: 'drop', col: 0 }, Math.random)).toThrow('dolu')
  })
  it('zor bot tek hamlede kazanacağı yeri kaçırmaz ve rakibin kazancını keser', () => {
    const win = play([0, 6, 1, 6, 2]) // sıra 1'de; 0 üçlü dizmiş
    expect(dorttas.bot(win, 1, 'zor', seeded(1))).toEqual({ t: 'drop', col: 3 })
    const take = play([0, 6, 1, 6, 2, 6]) // sıra 0'da, 3'e koyarsa kazanır
    expect(dorttas.bot(take, 0, 'zor', seeded(1))).toEqual({ t: 'drop', col: 3 })
  })
})
