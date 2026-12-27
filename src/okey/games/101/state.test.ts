import { describe, expect, it } from 'vitest'
import {
  calculateRound101Scores,
  canUseDiscard101,
  createGameState101,
  discard101FromHand,
  draw101FromWall,
  draw101FromDiscard,
  open101Double,
  open101Melds,
  lay101OnMeld,
} from './state'
import type { Tile } from '../okey/types'

const tile = (color: Tile['color'], number: number, id: string): Tile => ({
  id, color, number, isFakeJoker: false,
})

describe('101 Okey masa akışı', () => {
  it('22/21/21/21 taş dağıtır ve 20 taşı ortada bırakır', () => {
    const state = createGameState101(['a', 'b', 'c', 'd'], 'a', () => 0.31)
    expect(state.players.map((player) => player.tiles.length)).toEqual([22, 21, 21, 21])
    expect(state.wall).toHaveLength(20)
    expect(state.hasDrawn).toBe(true)
    expect(state.roundResult).toBeNull()
  })

  it('ilk oyuncu taş çekmeden taş atabilir ve sıra ilerler', () => {
    const state = createGameState101(['a', 'b', 'c', 'd'], 'a', () => 0.23)
    const next = discard101FromHand(state, 'a', state.players[0].tiles[0].id)
    expect(next.players[0].tiles).toHaveLength(21)
    expect(next.currentPlayerIndex).toBe(1)
    expect(next.hasDrawn).toBe(false)
  })

  it('sonraki oyuncu taş çekmeden atamaz', () => {
    const state = createGameState101(['a', 'b', 'c', 'd'], 'a', () => 0.27)
    const afterStart = discard101FromHand(state, 'a', state.players[0].tiles[0].id)
    expect(() => discard101FromHand(afterStart, 'b', afterStart.players[1].tiles[0].id)).toThrow()
  })

  it('duvardan taş çekince eline bir taş ekler', () => {
    const state = createGameState101(['a', 'b', 'c', 'd'], 'a', () => 0.29)
    const afterStart = discard101FromHand(state, 'a', state.players[0].tiles[0].id)
    const next = draw101FromWall(afterStart, 'b')
    expect(next.players[1].tiles).toHaveLength(22)
    expect(next.wall).toHaveLength(19)
  })


  it('atılan taşı aldıktan sonra aynı turda kullanmadan başka taş atamaz', () => {
    const state = createGameState101(['a', 'b', 'c', 'd'], 'a', () => 0.46)
    const discarded = tile('red', 13, 'must-use-discard')
    state.currentPlayerIndex = 1
    state.hasDrawn = false
    state.discard = [discarded]
    state.players[1].opened = true
    state.players[1].tableMelds = [[
      tile('red', 10, 'table-10'),
      tile('red', 11, 'table-11'),
      tile('red', 12, 'table-12'),
    ]]
    const drawn = draw101FromDiscard(state, 'b')
    expect(() => discard101FromHand(drawn, 'b', drawn.players[1].tiles[0].id)).toThrow('aynı turda')
  })

  it('masaya işlenemeyecek atılmış taşı almayı reddeder', () => {
    const state = createGameState101(['a', 'b', 'c', 'd'], 'a', () => 0.44)
    const discarded = tile('yellow', 2, 'discarded-unusable')
    state.currentPlayerIndex = 1
    state.hasDrawn = false
    state.discard = [discarded]
    state.players[1].opened = true
    state.players[1].tableMelds = [[
      tile('red', 10, 'table-r10'),
      tile('red', 11, 'table-r11'),
      tile('red', 12, 'table-r12'),
    ]]
    expect(() => draw101FromDiscard(state, 'b')).toThrow('aynı turda')
  })

  it('açılmış oyuncu rakibin masadaki perine işleyebileceği taşı da alabilir', () => {
    const state = createGameState101(['a', 'b', 'c', 'd'], 'a', () => 0.451)
    const discarded = tile('blue', 13, 'opponent-meld-discard')
    state.currentPlayerIndex = 1
    state.hasDrawn = false
    state.discard = [discarded]
    state.players[1].opened = true
    state.players[2].opened = true
    state.players[2].tableMelds = [[
      tile('blue', 10, 'opponent-blue-10'),
      tile('blue', 11, 'opponent-blue-11'),
      tile('blue', 12, 'opponent-blue-12'),
    ]]
    const next = draw101FromDiscard(state, 'b')
    expect(next.players[1].tiles.some((item) => item.id === discarded.id)).toBe(true)
    const processed = lay101OnMeld(next, 'b', discarded.id, 'c', 0)
    expect(processed.players[2].tableMelds[0].some((item) => item.id === discarded.id)).toBe(true)
  })

  it('gerçek okeyle beşinci çifti tamamlayan atılmış taşı alabilir', () => {
    const state = createGameState101(['a', 'b', 'c', 'd'], 'a', () => 0.453)
    const realOkey = state.okey
    const singles = [
      tile('blue', 12, 'wild-single-1'),
      tile('yellow', 3, 'wild-single-2'),
      tile('black', 8, 'wild-single-3'),
      tile('red', 2, 'wild-single-4'),
    ]
    const pairs = Array.from({ length: 4 }, (_, index) => [
      tile('red', index + 1, `wild-pair-${index}-a`),
      tile('red', index + 1, `wild-pair-${index}-b`),
    ])
    state.currentPlayerIndex = 1
    state.hasDrawn = false
    state.discard = [realOkey]
    state.players[1].tiles = [...pairs.flat(), ...singles]
    expect(canUseDiscard101(state, 'b')).toBe(true)
    const next = draw101FromDiscard(state, 'b')
    expect(next.players[1].tiles.some((item) => item.id === realOkey.id)).toBe(true)
  })

  it('sahte okeyle beşinci çifti tamamlayan atılmış taşı alabilir', () => {
    const state = createGameState101(['a', 'b', 'c', 'd'], 'a', () => 0.452)
    const fake: Tile = { id: 'discard-fake-pair', color: 'yellow', number: 0, isFakeJoker: true }
    const pairs = Array.from({ length: 4 }, (_, index) => [
      tile('red', index + 1, `discard-pair-${index}-a`),
      tile('red', index + 1, `discard-pair-${index}-b`),
    ])
    const okeyFace = tile(state.okey.color, state.okey.number, 'discard-matching-okey-face')
    state.currentPlayerIndex = 1
    state.hasDrawn = false
    state.discard = [fake]
    state.players[1].tiles = [...pairs.flat(), okeyFace]
    expect(canUseDiscard101(state, 'b')).toBe(true)
    const next = draw101FromDiscard(state, 'b')
    expect(next.players[1].tiles.some((item) => item.id === fake.id)).toBe(true)
  })

  it('masadaki pere aynı turda işlenebilecek atılmış taşı alır', () => {
    const state = createGameState101(['a', 'b', 'c', 'd'], 'a', () => 0.45)
    const discarded = tile('red', 13, 'discarded-usable')
    state.currentPlayerIndex = 1
    state.hasDrawn = false
    state.discard = [discarded]
    state.players[1].opened = true
    state.players[1].tableMelds = [[
      tile('red', 10, 'table-r10'),
      tile('red', 11, 'table-r11'),
      tile('red', 12, 'table-r12'),
    ]]
    const next = draw101FromDiscard(state, 'b')
    expect(next.players[1].tiles.some((item) => item.id === discarded.id)).toBe(true)
    const processed = lay101OnMeld(next, 'b', discarded.id, 'b', 0)
    const completedTurn = discard101FromHand(processed, 'b', processed.players[1].tiles[0].id)
    expect(completedTurn.hasDrawn).toBe(false)
  })

  it('geçerli 101 açılışını oyuncunun elinden masaya taşır', () => {
    const state = createGameState101(['a', 'b', 'c', 'd'], 'a', () => 0.33)
    const melds = [
      [tile('red', 10, 'r10'), tile('red', 11, 'r11'), tile('red', 12, 'r12')],
      [tile('blue', 10, 'b10'), tile('blue', 11, 'b11'), tile('blue', 12, 'b12')],
      [tile('black', 11, 'k11'), tile('black', 12, 'k12'), tile('black', 13, 'k13')],
    ]
    state.players[0].tiles = [...melds.flat(), ...state.players[0].tiles.slice(0, 13)]
    const next = open101Melds(state, 'a', melds)
    expect(next.players[0].opened).toBe(true)
    expect(next.players[0].tableMelds).toHaveLength(3)
    expect(next.players[0].tiles).toHaveLength(13)
  })

  it('açılışta atılacak taş kalmıyorsa eli tamamen açmayı reddeder', () => {
    const state = createGameState101(['a', 'b', 'c', 'd'], 'a', () => 0.34)
    const melds = [
      [tile('red', 10, 'r10'), tile('red', 11, 'r11'), tile('red', 12, 'r12')],
      [tile('blue', 10, 'b10'), tile('blue', 11, 'b11'), tile('blue', 12, 'b12')],
      [tile('black', 10, 'k10'), tile('black', 11, 'k11'), tile('black', 12, 'k12')],
    ]
    state.players[0].tiles = melds.flat()
    expect(() => open101Melds(state, 'a', melds)).toThrow('atmak için elinde en az bir taş kalmalıdır')
  })

  it('aynı taşın birden fazla per olarak açılmasını reddeder', () => {
    const state = createGameState101(['a', 'b', 'c', 'd'], 'a', () => 0.35)
    const shared = tile('red', 10, 'shared')
    const melds = [
      [shared, tile('red', 11, 'r11'), tile('red', 12, 'r12')],
      [shared, tile('blue', 10, 'b10'), tile('black', 10, 'k10')],
    ]
    state.players[0].tiles = [...melds.flat(), ...state.players[0].tiles]
    expect(() => open101Melds(state, 'a', melds)).toThrow()
  })

  it('çift açan oyuncu bir turda en fazla iki taşı serilere işleyebilir', () => {
    const state = createGameState101(['a', 'b', 'c', 'd'], 'a', () => 0.415)
    state.players[0].opened = true
    state.players[0].tablePairs = [[tile('yellow', 1, 'pair-a'), tile('yellow', 1, 'pair-b')]]
    state.players[0].tableMelds = [
      [tile('red', 10, 'double-r10'), tile('red', 11, 'double-r11'), tile('red', 12, 'double-r12')],
      [tile('blue', 10, 'double-b10'), tile('blue', 11, 'double-b11'), tile('blue', 12, 'double-b12')],
      [tile('black', 10, 'double-k10'), tile('black', 11, 'double-k11'), tile('black', 12, 'double-k12')],
    ]
    state.players[0].tiles = [
      tile('red', 13, 'double-hand-r13'),
      tile('blue', 13, 'double-hand-b13'),
      tile('black', 13, 'double-hand-k13'),
    ]
    const once = lay101OnMeld(state, 'a', 'double-hand-r13', 'a', 0)
    const twice = lay101OnMeld(once, 'a', 'double-hand-b13', 'a', 1)
    expect(() => lay101OnMeld(twice, 'a', 'double-hand-k13', 'a', 2)).toThrow('en fazla iki taş')
  })

  it('çift açanın işleme sayacı tur bitince sıfırlanır', () => {
    const state = createGameState101(['a', 'b', 'c', 'd'], 'a', () => 0.416)
    state.players[0].opened = true
    state.players[0].tablePairs = [[tile('yellow', 1, 'reset-pair-a'), tile('yellow', 1, 'reset-pair-b')]]
    state.players[0].tableMelds = [[tile('red', 10, 'reset-r10'), tile('red', 11, 'reset-r11'), tile('red', 12, 'reset-r12')]]
    state.players[0].tiles = [tile('red', 13, 'reset-hand-13'), tile('blue', 10, 'reset-hand-b10'), tile('black', 7, 'reset-hand-k7')]
    const once = lay101OnMeld(state, 'a', 'reset-hand-13', 'a', 0)
    expect(once.processedMeldTilesThisTurn).toBe(1)
    const ended = discard101FromHand(once, 'a', 'reset-hand-b10')
    expect(ended.processedMeldTilesThisTurn).toBe(0)
  })

  it('açılmış oyuncu kendi veya rakibin geçerli perine taş işler', () => {
    const state = createGameState101(['a', 'b', 'c', 'd'], 'a', () => 0.41)
    state.players[0].opened = true
    state.players[0].tableMelds = [[
      tile('red', 10, 'table-10'),
      tile('red', 11, 'table-11'),
      tile('red', 12, 'table-12'),
    ]]
    state.players[0].tiles = [tile('red', 13, 'hand-13'), tile('blue', 2, 'hand-2')]
    const next = lay101OnMeld(state, 'a', 'hand-13', 'a', 0)
    expect(next.players[0].tiles).toHaveLength(1)
    expect(next.players[0].tableMelds[0]).toHaveLength(4)
    expect(state.players[0].tableMelds[0]).toHaveLength(3)
  })

  it('geçersiz taşı masadaki pere işlemeyi reddeder', () => {
    const state = createGameState101(['a', 'b', 'c', 'd'], 'a', () => 0.43)
    state.players[0].opened = true
    state.players[0].tableMelds = [[
      tile('red', 10, 'table-10'),
      tile('red', 11, 'table-11'),
      tile('red', 12, 'table-12'),
    ]]
    state.players[0].tiles = [tile('blue', 7, 'hand-7')]
    expect(() => lay101OnMeld(state, 'a', 'hand-7', 'a', 0)).toThrow()
  })

  it('sahte okeyi temsil ettiği okey taşıyla çift açılışta kabul eder', () => {
    const state = createGameState101(['a', 'b', 'c', 'd'], 'a', () => 0.371)
    const fake: Tile = { id: 'fake-pair-open', color: 'yellow', number: 0, isFakeJoker: true }
    const okeyFace = tile(state.okey.color, state.okey.number, 'matching-okey-face')
    const otherPairs = Array.from({ length: 4 }, (_, index) => [
      tile('red', index + 1, `fake-pair-${index}-a`),
      tile('red', index + 1, `fake-pair-${index}-b`),
    ])
    const pairs = [[fake, okeyFace], ...otherPairs]
    state.players[0].tiles = [...pairs.flat(), tile('black', 13, 'discard-after-pairs')]
    const next = open101Double(state, 'a', pairs)
    expect(next.players[0].opened).toBe(true)
    expect(next.players[0].tablePairs[0].map((item) => item.id)).toEqual([fake.id, okeyFace.id])
  })

  it('beş çiftle açılışı destekler', () => {
    const state = createGameState101(['a', 'b', 'c', 'd'], 'a', () => 0.37)
    const pairs = Array.from({ length: 5 }, (_, index) => [
      tile('red', index + 1, `p${index}a`),
      tile('red', index + 1, `p${index}b`),
    ])
    state.players[0].tiles = [...pairs.flat(), ...state.players[0].tiles]
    const next = open101Double(state, 'a', pairs)
    expect(next.players[0].opened).toBe(true)
    expect(next.players[0].tablePairs).toHaveLength(5)
  })

  it('el bitince kazananı ve varsayılan ceza puanlarını kaydeder', () => {
    const state = createGameState101(['a', 'b', 'c', 'd'], 'a', () => 0.39)
    state.players[0].opened = true
    state.players[0].tiles = [tile('red', 5, 'winner-last')]
    state.players[1].opened = true
    state.players[1].tiles = [tile('blue', 7, 'b7'), tile('black', 9, 'k9')]
    state.players[2].opened = false
    state.players[2].tiles = [tile('yellow', 1, 'y1')]
    state.players[3].opened = true
    state.players[3].tiles = [tile('red', 4, 'r4')]

    const result = discard101FromHand(state, 'a', 'winner-last')
    expect(result.finished).toBe(true)
    expect(result.winnerId).toBe('a')
    expect(result.roundResult).toEqual({
      winnerId: 'a',
      reason: 'finish',
      scores: { a: 0, b: 16, c: 202, d: 4 },
    })
    expect(() => discard101FromHand(result, 'a', 'winner-last')).toThrow('Oyun sona erdi')
  })

  it('ceza puanlarını ayrı hesaplar ve açmamış oyuncuya 202 yazar', () => {
    const players = [
      { playerId: 'a', opened: true, tiles: [tile('red', 3, 'a3')], tableMelds: [], tablePairs: [] },
      { playerId: 'b', opened: false, tiles: [tile('blue', 8, 'b8')], tableMelds: [], tablePairs: [] },
      { playerId: 'c', opened: true, tiles: [{ id: 'fake-c', color: 'yellow' as const, number: 0, isFakeJoker: true }, tile('blue', 7, 'c7')], tableMelds: [], tablePairs: [] },
      { playerId: 'd', opened: true, tiles: [tile('yellow', 2, 'd2')], tableMelds: [], tablePairs: [[tile('red', 1, 'd-pair-a'), tile('red', 1, 'd-pair-b')]] },
    ]
    expect(calculateRound101Scores(players, 'a', tile('yellow', 6, 'okey'))).toEqual({ a: 0, b: 202, c: 13, d: 4 })
  })
})
