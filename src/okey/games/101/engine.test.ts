import { describe, expect, it } from 'vitest'
import {
  canOpen101,
  canOpenDouble101,
  evaluateMeld101,
  handPenalty101,
  isPair101,
  findPairs101,
} from './engine'
import type { Tile } from '../okey/types'

const tile = (color: Tile['color'], number: number, id = `${color}-${number}`): Tile => ({
  id, color, number, isFakeJoker: false,
})
const indicator = tile('red', 5, 'indicator')
const okey = tile('red', 6, 'okey')

describe('101 Okey kural motoru', () => {
  it('aynı renkte ardışık taşlardan per oluşturur ve puanlar', () => {
    const meld = [tile('blue', 10), tile('blue', 11), tile('blue', 12)]
    expect(evaluateMeld101(meld, okey, indicator)).toEqual({ valid: true, kind: 'run', points: 33 })
  })

  it('farklı renklerde aynı sayı grubunu tanır', () => {
    const meld = [tile('red', 12), tile('blue', 12), tile('black', 12)]
    expect(evaluateMeld101(meld, okey, indicator)).toEqual({ valid: true, kind: 'group', points: 36 })
  })

  it('aynı renkte tekrar eden sayıyı geçersiz sayar', () => {
    const meld = [tile('blue', 4), tile('blue', 4, 'blue-4-copy'), tile('blue', 5)]
    expect(evaluateMeld101(meld, okey, indicator).valid).toBe(false)
  })

  it('101 puana ulaşan geçerli perlerle açmaya izin verir', () => {
    const melds = [
      [tile('red', 10), tile('red', 11), tile('red', 12)],
      [tile('blue', 10), tile('blue', 11), tile('blue', 12)],
      [tile('black', 11), tile('black', 12), tile('black', 13)],
    ]
    expect(canOpen101(melds, okey, indicator)).toBe(true)
  })

  it('aynı taşı iki farklı per içinde kullanarak açmayı reddeder', () => {
    const shared = tile('red', 10, 'shared')
    const melds = [
      [shared, tile('red', 11), tile('red', 12)],
      [shared, tile('blue', 10), tile('black', 10)],
    ]
    expect(canOpen101(melds, okey, indicator)).toBe(false)
  })

  it('101 puanın altında açmayı reddeder', () => {
    const melds = [[tile('red', 1), tile('red', 2), tile('red', 3)]]
    expect(canOpen101(melds, okey, indicator)).toBe(false)
  })

  it('gerçek okeyi per içinde joker olarak kullanır', () => {
    const meld = [tile('blue', 10), tile('blue', 11), tile('red', 6, 'wild')]
    expect(evaluateMeld101(meld, okey, indicator).valid).toBe(true)
  })

  it('çift açılış için en az beş gerçek çift ister', () => {
    const pairs = Array.from({ length: 5 }, (_, index) => [
      tile('red', index + 1, `pair-${index}-a`),
      tile('red', index + 1, `pair-${index}-b`),
    ])
    expect(pairs.every((pair) => isPair101(pair))).toBe(true)
    expect(canOpenDouble101(pairs)).toBe(true)
    expect(canOpenDouble101(pairs.slice(0, 4))).toBe(false)
  })

  it('aynı taşı iki çiftte tekrar kullanarak çift açmayı reddeder', () => {
    const sharedA = tile('red', 1, 'shared-a')
    const sharedB = tile('red', 1, 'shared-b')
    const pairs = [
      [sharedA, sharedB],
      [sharedA, tile('blue', 1, 'blue-1')],
      [tile('black', 2, 'black-2a'), tile('black', 2, 'black-2b')],
      [tile('yellow', 3, 'yellow-3a'), tile('yellow', 3, 'yellow-3b')],
      [tile('blue', 4, 'blue-4a'), tile('blue', 4, 'blue-4b')],
    ]
    expect(canOpenDouble101(pairs)).toBe(false)
  })

  it('gerçek okeyi herhangi bir doğal taşın çifti olarak kullanır', () => {
    const realOkey = tile('red', 6, 'real-okey')
    const unrelated = tile('blue', 12, 'unrelated')
    expect(isPair101([realOkey, unrelated], okey)).toBe(true)
    expect(isPair101([realOkey, tile('yellow', 3, 'another')], okey)).toBe(true)
  })

  it('iki gerçek jokeri tek başına çift saymaz', () => {
    const first = tile('red', 6, 'real-okey-a')
    const second = tile('red', 6, 'real-okey-b')
    expect(isPair101([first, second], okey)).toBe(false)
  })

  it('gerçek okeyle beş çifti otomatik bulur', () => {
    const realOkey = tile('red', 6, 'real-okey-search')
    const singles = [
      tile('blue', 12, 'single-1'),
      tile('yellow', 3, 'single-2'),
      tile('black', 8, 'single-3'),
      tile('red', 2, 'single-4'),
    ]
    const pairs = Array.from({ length: 4 }, (_, index) => [
      tile('red', index + 1, `natural-${index}-a`),
      tile('red', index + 1, `natural-${index}-b`),
    ])
    const found = findPairs101([...pairs.flat(), realOkey, ...singles], okey)
    expect(found).not.toBeNull()
    expect(found).toHaveLength(5)
    expect(found?.some((pair) => pair.some((item) => item.id === realOkey.id) && pair.some((item) => singles.some((single) => single.id === item.id)))).toBe(true)
  })

  it('iki gerçek okeyi iki ayrı taşla çiftleyerek beş çift oluşturur', () => {
    const jokers = [tile('red', 6, 'real-pair-joker-a'), tile('red', 6, 'real-pair-joker-b')]
    const naturalPairs = Array.from({ length: 4 }, (_, index) => [
      tile('blue', index + 1, `two-joker-pair-${index}-a`),
      tile('blue', index + 1, `two-joker-pair-${index}-b`),
    ])
    const found = findPairs101([...jokers, ...naturalPairs.flat()], okey)
    expect(found).toHaveLength(5)
    expect(found?.flat()).toHaveLength(10)
    expect(found?.filter((pair) => pair.some((item) => jokers.some((joker) => joker.id === item.id)))).toHaveLength(2)
  })

  it('sahte okeyi temsil ettiği okey taşıyla geçerli çift sayar', () => {
    const fake: Tile = { id: 'fake-pair', color: 'yellow', number: 0, isFakeJoker: true }
    const representedOkey = tile('red', 6, 'represented-okey')
    expect(isPair101([fake, representedOkey], okey)).toBe(true)
    expect(canOpenDouble101([
      [fake, representedOkey],
      [tile('blue', 1, 'p2a'), tile('blue', 1, 'p2b')],
      [tile('black', 2, 'p3a'), tile('black', 2, 'p3b')],
      [tile('yellow', 3, 'p4a'), tile('yellow', 3, 'p4b')],
      [tile('red', 4, 'p5a'), tile('red', 4, 'p5b')],
    ], 5, okey)).toBe(true)
  })

  it('sahte okeyin farklı bir yüzle çift olmasını reddeder', () => {
    const fake: Tile = { id: 'fake-wrong-pair', color: 'yellow', number: 0, isFakeJoker: true }
    expect(isPair101([fake, tile('blue', 6, 'not-the-okey-face')], okey)).toBe(false)
  })

  it('sahte okeyi okey taşının yüzüyle cezaya ekler', () => {
    const fake: Tile = { id: 'fake', color: 'yellow', number: 0, isFakeJoker: true }
    expect(handPenalty101([fake, tile('blue', 7)], okey)).toBe(13)
  })

  it('sahte okeyi gösterge yerine okey taşının yüzü olarak değerlendirir', () => {
    const fake = { id: 'fake', color: 'yellow' as const, number: 0, isFakeJoker: true }
    expect(evaluateMeld101([
      tile('red', 4, 'r4'), tile('red', 5, 'r5'), fake, tile('red', 7, 'r7'),
    ], okey, indicator).valid).toBe(true)
  })

  it('101 serisinde 12-13-1 dizisini reddeder', () => {
    expect(evaluateMeld101([
      tile('blue', 12, 'b12'), tile('blue', 13, 'b13'), tile('blue', 1, 'b1'),
    ], okey, indicator).valid).toBe(false)
  })

  it('elde kalan gerçek okeyi 101 ceza puanı olarak hesaplar', () => {
    const realOkey = tile('red', 6, 'leftover-real-okey')
    expect(handPenalty101([realOkey], okey)).toBe(101)
  })

  it('elde kalan sahte okeyi gösterge değil okey yüzünün sayı değeriyle hesaplar', () => {
    const fake: Tile = { id: 'leftover-fake', color: 'yellow', number: 0, isFakeJoker: true }
    expect(handPenalty101([fake], okey)).toBe(6)
  })

})
