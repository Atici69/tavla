import { describe, expect, it } from 'vitest'
import {
  canFinishHand, createRound, createTileSet, dealHands, dealRound, getNextTile,
  isSameColorRun, isSameNumberGroup, shuffleTiles,
} from './engine'
import type { Tile } from './types'

const tile = (color: Tile['color'], number: number, id = `${color}-${number}`): Tile => ({
  id, color, number, isFakeJoker: false,
})

describe('Klasik Okey temel motoru', () => {
  it('106 taşlık standart set oluşturur', () => {
    const tiles = createTileSet()
    expect(tiles).toHaveLength(106)
    expect(tiles.filter((item) => item.isFakeJoker)).toHaveLength(2)
  })
  it('gösterge taşının bir sonraki sayısını okey kabul eder', () => {
    expect(getNextTile(tile('red', 7)).number).toBe(8)
    expect(getNextTile(tile('blue', 13)).number).toBe(1)
  })
  it('taşları kaybetmeden karıştırır', () => {
    const tiles = createTileSet()
    const shuffled = shuffleTiles(tiles, () => 0.42)
    expect(shuffled).toHaveLength(tiles.length)
    expect(new Set(shuffled.map((item) => item.id)).size).toBe(106)
  })
  it('4 oyuncuya 14, ilk oyuncuya 15 taş dağıtır', () => {
    const round = createRound(() => 0.37)
    const hands = dealHands(round, ['a', 'b', 'c', 'd'], 'a')
    expect(round.tiles).toHaveLength(105)
    expect(round.tiles.some((item) => item.id === round.indicator.id)).toBe(false)
    expect(hands.map((hand) => hand.tiles.length)).toEqual([15, 14, 14, 14])
  })
  it('dağıtım sonunda 48 taşı ortada bırakır ve taşları çoğaltmaz', () => {
    const round = createRound(() => 0.19)
    const result = dealRound(round, ['a', 'b', 'c', 'd'], 'a')
    expect(result.wall).toHaveLength(48)
    const allIds = [...result.hands.flatMap((hand) => hand.tiles.map((item) => item.id)), ...result.wall.map((item) => item.id)]
    expect(allIds).toHaveLength(105)
    expect(new Set(allIds).size).toBe(105)
  })
  it('aynı renkte ardışık seriyi tanır', () => {
    expect(isSameColorRun([tile('red', 4), tile('red', 5), tile('red', 6)])).toBe(true)
    expect(isSameColorRun([tile('red', 4), tile('red', 6), tile('red', 7)])).toBe(false)
  })
  it('farklı renklerde aynı sayı grubunu tanır', () => {
    expect(isSameNumberGroup([tile('red', 9), tile('blue', 9), tile('black', 9)])).toBe(true)
    expect(isSameNumberGroup([tile('red', 9), tile('red', 9, 'red-9-copy'), tile('blue', 9)])).toBe(false)
  })
  it('sahte okeyi gösterge olarak kabul etmez', () => {
    expect(() => getNextTile({ id: 'fake', color: 'yellow', number: 0, isFakeJoker: true })).toThrow()
  })
})

describe('Klasik Okey bitiş kontrolü', () => {
  const indicator = tile('red', 5, 'indicator')
  const okey = tile('red', 6, 'okey')
  it('14 taşı geçerli iki seri ve iki grup halinde tamamlar', () => {
    const hand = [
      tile('blue', 1), tile('blue', 2), tile('blue', 3),
      tile('black', 4), tile('black', 5), tile('black', 6),
      tile('red', 8), tile('blue', 8), tile('yellow', 8), tile('black', 8),
      tile('red', 10), tile('blue', 10), tile('black', 10), tile('yellow', 10),
    ]
    expect(canFinishHand(hand, okey, indicator)).toBe(true)
  })
  it('gerçek okeyi eksik grup taşı yerine kullanır', () => {
    const hand = [
      tile('blue', 1), tile('blue', 2), tile('blue', 3),
      tile('black', 4), tile('black', 5), tile('black', 6),
      tile('red', 8), tile('blue', 8), tile('yellow', 8), tile('black', 8),
      tile('red', 10), tile('blue', 10), tile('black', 10), tile('red', 6, 'wild-copy'),
    ]
    expect(canFinishHand(hand, okey, indicator)).toBe(true)
  })
  it('14 taş tamamlanmıyorsa bitiş vermez', () => {
    const hand = Array.from({ length: 14 }, (_, index) => tile(index % 2 ? 'red' : 'blue', index < 7 ? index * 2 + 1 : (index - 7) * 2 + 1, `x-${index}`))
    expect(canFinishHand(hand, okey, indicator)).toBe(false)
  })
  it('14 taş dışındaki elleri bitmiş saymaz', () => {
    expect(canFinishHand(Array.from({ length: 13 }, (_, index) => tile('blue', index + 1)), okey, indicator)).toBe(false)
  })
  it('sahte okeyi gösterge değil okey taşının yüzü olarak kullanır', () => {
    const hand = [
      tile('red', 4), tile('red', 5),
      { id: 'fake-as-okey', color: 'yellow' as const, number: 0, isFakeJoker: true },
      tile('red', 7), tile('red', 8),
      tile('blue', 1), tile('blue', 2), tile('blue', 3),
      tile('black', 4), tile('black', 5), tile('black', 6),
      tile('yellow', 9), tile('yellow', 10), tile('yellow', 11),
    ]
    expect(canFinishHand(hand, okey, indicator)).toBe(true)
  })
  it('yedi çiftle bitişi kabul eder', () => {
    const hand = Array.from({ length: 7 }, (_, index) => [
      tile((['red', 'blue', 'black', 'yellow'][index % 4]) as Tile['color'], index + 1, `pair-${index}-a`),
      tile((['red', 'blue', 'black', 'yellow'][index % 4]) as Tile['color'], index + 1, `pair-${index}-b`),
    ]).flat()
    expect(canFinishHand(hand, okey, indicator)).toBe(true)
  })
  it('12-13-1 serisiyle tamamlanan eli bitmiş sayar', () => {
    const hand = [
      tile('red', 12), tile('red', 13), tile('red', 1),
      tile('blue', 1), tile('blue', 2), tile('blue', 3),
      tile('red', 8), tile('blue', 8), tile('yellow', 8), tile('black', 8),
      tile('red', 10), tile('blue', 10), tile('black', 10), tile('yellow', 10),
    ]
    expect(canFinishHand(hand, okey, indicator)).toBe(true)
  })
  it('13-1-2 dizilimiyle tamamlanan eli reddeder', () => {
    const hand = [
      tile('red', 13), tile('red', 1), tile('red', 2),
      tile('blue', 1), tile('blue', 2), tile('blue', 3),
      tile('red', 8), tile('blue', 8), tile('yellow', 8), tile('black', 8),
      tile('red', 10), tile('blue', 10), tile('black', 10), tile('yellow', 10),
    ]
    expect(canFinishHand(hand, okey, indicator)).toBe(false)
  })
  it('12-13-1 serisini kabul eder', () => {
    expect(isSameColorRun([tile('red', 12), tile('red', 13), tile('red', 1)])).toBe(true)
  })
  it('13-1-2 serisini reddeder', () => {
    expect(isSameColorRun([tile('red', 13), tile('red', 1), tile('red', 2)])).toBe(false)
  })

  it('yedi çiftte gerçek okeyi eşleşmemiş doğal taşın çifti olarak kullanır', () => {
    const naturalPairs = Array.from({ length: 6 }, (_, index) => [
      tile((['red', 'blue', 'black', 'yellow'][index % 4]) as Tile['color'], index + 1, `seven-pair-${index}-a`),
      tile((['red', 'blue', 'black', 'yellow'][index % 4]) as Tile['color'], index + 1, `seven-pair-${index}-b`),
    ]).flat()
    const unmatched = tile('black', 13, 'unmatched-for-okey')
    const realOkey = tile('red', 6, 'real-okey-for-seven-pairs')
    expect(canFinishHand([...naturalPairs, unmatched, realOkey], okey, indicator)).toBe(true)
  })

})
