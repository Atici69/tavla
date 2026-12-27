import { describe, expect, it } from 'vitest'
import { seeded } from '../core/types'
import { legalMoves, satranc, type ChessState } from './rules'

const sq = (n: string) => (n.charCodeAt(0) - 97) + (Number(n[1]) - 1) * 8
const mv = (s: ChessState, from: string, to: string, promo?: 'q' | 'r' | 'b' | 'n') => satranc.apply(s, s.turn, { t: 'move', from: sq(from), to: sq(to), promo }, Math.random)
const line = (moves: string) => moves.split(' ').reduce((s, m) => mv(s, m.slice(0, 2), m.slice(2, 4), (m[4] as 'q') || undefined), satranc.create(2, Math.random))
/** Konumdaki hamle sayıları (perft): hamle üretiminin doğruluğu için bilinen değerler. */
function perft(s: ChessState, depth: number): number {
  if (depth === 0) return 1
  return legalMoves(s).reduce((sum, m) => sum + perft(satranc.apply(s, s.turn, { t: 'move', ...m }, Math.random), depth - 1), 0)
}

describe('satranç', () => {
  it('başlangıçta 20 hamle; 3 derinlikte 8902 konum (perft)', () => {
    const s = satranc.create(2, Math.random)
    expect(legalMoves(s)).toHaveLength(20)
    expect(perft(s, 3)).toBe(8902)
  }, 30_000)
  it('çoban matı', () => {
    expect(line('e2e4 e7e5 f1c4 b8c6 d1h5 g8f6 h5f7').result).toMatchObject({ winners: [0], reason: 'Şah mat' })
  })
  it('kısa rok kale ile şahın yerini değiştirir', () => {
    const s = line('e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 e1g1')
    expect(s.board[sq('g1')]).toBe('K')
    expect(s.board[sq('f1')]).toBe('R')
    expect(s.castle).toBe('kq')
  })
  it('geçerken alma', () => {
    const s = line('e2e4 a7a6 e4e5 d7d5 e5d6')
    expect(s.board[sq('d5')]).toBe('')
    expect(s.board[sq('d6')]).toBe('P')
  })
  it('terfi', () => {
    const s = line('h2h4 g7g5 h4g5 h7h6 g5g6 a7a6 g6g7 a6a5 g7h8q')
    expect(s.board[sq('h8')]).toBe('Q')
  })
  it('şah çekilmişken kurtarmayan hamle reddedilir', () => {
    const s = line('e2e4 f7f6 d2d4 g7g5 d1h5')
    expect(s.result).toMatchObject({ winners: [0], reason: 'Şah mat' })
    const check = line('e2e4 e7e5 d1h5 b8c6 h5f7')
    expect(check.result).toBeNull()
    expect(() => mv(check, 'a7', 'a6')).toThrow('Şahın tehdit')
  })
  it('zor bot bir hamlede matı bulur', () => {
    const s = line('e2e4 e7e5 f1c4 b8c6 d1h5 g8f6')
    expect(satranc.bot(s, 0, 'zor', seeded(1))).toMatchObject({ from: sq('h5'), to: sq('f7') })
  })
})
