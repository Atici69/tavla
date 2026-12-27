import { describe, expect, it } from 'vitest'
import { chooseBotDiscard101, findBotOpening101 } from './bot'
import { handPenalty101 } from './engine'
import type { Tile } from '../okey/types'

const tile = (color: Tile['color'], number: number, id: string): Tile => ({
  id, color, number, isFakeJoker: false,
})

describe('101 bot strategy', () => {
  const okey = tile('yellow', 13, 'okey')
  const indicator = tile('yellow', 12, 'indicator')

  it('finds disjoint natural melds that reach the opening threshold', () => {
    const hand = [
      tile('red', 10, 'r10'), tile('red', 11, 'r11'), tile('red', 12, 'r12'),
      tile('blue', 10, 'b10'), tile('blue', 11, 'b11'), tile('blue', 12, 'b12'),
      tile('black', 10, 'k10'), tile('black', 11, 'k11'), tile('black', 12, 'k12'),
      tile('yellow', 1, 'y1'), tile('yellow', 2, 'y2'), tile('yellow', 3, 'y3'),
    ]
    const opening = findBotOpening101(hand, okey, indicator)
    expect(opening).not.toBeNull()
    expect(opening!.points).toBeGreaterThanOrEqual(101)
    const ids = opening!.melds.flat().map((item) => item.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('uses a real okey as a wildcard in the opening search', () => {
    const hand = [
      tile('red', 10, 'r10'), tile('red', 11, 'r11'), tile('red', 12, 'r12'),
      tile('blue', 10, 'b10'), tile('blue', 11, 'b11'), tile('blue', 12, 'b12'),
      tile('black', 10, 'k10'), tile('black', 11, 'k11'), tile('black', 12, 'k12'),
      tile('yellow', 13, 'real-okey'),
    ]
    const opening = findBotOpening101(hand, okey, indicator)
    expect(opening).not.toBeNull()
    expect(opening!.points).toBeGreaterThanOrEqual(101)
    expect(opening!.melds.flat().some((item) => item.id === 'real-okey')).toBe(true)
  })

  it('uses a real okey as a wildcard to complete a run and reach 101', () => {
    const realOkey = tile('yellow', 13, 'real-okey')
    const hand = [
      tile('red', 10, 'r10'), tile('red', 12, 'r12'), realOkey,
      tile('blue', 10, 'b10'), tile('blue', 11, 'b11'), tile('blue', 12, 'b12'),
      tile('black', 10, 'k10'), tile('black', 11, 'k11'), tile('black', 12, 'k12'),
      tile('yellow', 1, 'y1'), tile('yellow', 2, 'y2'), tile('yellow', 3, 'y3'),
    ]
    const opening = findBotOpening101(hand, okey, indicator)
    expect(opening).not.toBeNull()
    expect(opening!.points).toBeGreaterThanOrEqual(101)
    expect(opening!.melds.flat().some((item) => item.id === realOkey.id)).toBe(true)
    expect(new Set(opening!.melds.flat().map((item) => item.id)).size).toBe(opening!.melds.flat().length)
  })

  it('values a fake joker as the okey tile rather than the indicator', () => {
    const fake = { id: 'fake', color: 'yellow' as const, number: 0, isFakeJoker: true }
    const fakeOkey = tile('red', 6, 'fake-okey')
    const fakeIndicator = tile('red', 5, 'fake-indicator')
    const opening = findBotOpening101([
      tile('red', 3, 'run-3'), tile('red', 4, 'run-4'), tile('red', 5, 'run-5'), fake, tile('red', 7, 'run-7'), tile('red', 8, 'run-8'), tile('red', 9, 'run-9'),
      tile('blue', 10, 'b10'), tile('blue', 11, 'b11'), tile('blue', 12, 'b12'),
      tile('black', 10, 'k10'), tile('black', 11, 'k11'), tile('black', 12, 'k12'),
      tile('yellow', 1, 'y1'), tile('yellow', 2, 'y2'), tile('yellow', 3, 'y3'),
    ], fakeOkey, fakeIndicator)
    expect(opening).not.toBeNull()
    expect(handPenalty101([fake], fakeOkey)).toBe(6)
  })

  it('discards an isolated high tile instead of breaking a connected run', () => {
    const hand = [
      tile('red', 11, 'run-11'),
      tile('red', 12, 'run-12'),
      tile('blue', 13, 'isolated-13'),
    ]
    expect(chooseBotDiscard101(hand, indicator, okey)?.id).toBe('isolated-13')
  })

  it('hard zorlukta yüksek değerli bağlantılı taşı orta seviyeye göre daha iyi korur', () => {
    const hand = [
      tile('red', 11, 'red-11'),
      tile('red', 13, 'red-13'),
      tile('blue', 7, 'blue-7'),
    ]
    expect(chooseBotDiscard101(hand, indicator, okey, 'medium')?.id).toBe('red-13')
    expect(chooseBotDiscard101(hand, indicator, okey, 'hard')?.id).toBe('blue-7')
  })

  it('keeps the real okey when another tile can be discarded', () => {
    const hand = [
      tile('yellow', 13, 'real-okey'),
      tile('red', 2, 'low'),
    ]
    expect(chooseBotDiscard101(hand, indicator, okey)?.id).toBe('low')
  })
})
