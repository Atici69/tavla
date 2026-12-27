import { describe, expect, it } from 'vitest'
import type { PlayerHand, Tile } from './types'
import { chooseBotDiscard, playBotTurn, tilePotential } from './bot'
import { createGameState, discardFromHand } from './turns'

const tile = (id: string, color: Tile['color'], number: number): Tile => ({
  id, color, number, isFakeJoker: false,
})

function stateWithDiscard() {
  const hands: PlayerHand[] = [
    { playerId: 'a', tiles: Array.from({ length: 15 }, (_, i) => tile(`a-${i}`, 'yellow', (i % 13) + 1)) },
    { playerId: 'bot', tiles: [
      tile('b1', 'red', 4), tile('b2', 'red', 5), tile('b3', 'blue', 9),
      ...Array.from({ length: 11 }, (_, i) => tile(`b-${i}`, 'black', (i % 13) + 1)),
    ] },
    { playerId: 'c', tiles: Array.from({ length: 14 }, (_, i) => tile(`c-${i}`, 'blue', (i % 13) + 1)) },
    { playerId: 'd', tiles: Array.from({ length: 14 }, (_, i) => tile(`d-${i}`, 'yellow', (i % 13) + 1)) },
  ]
  const initial = createGameState(hands, [tile('wall', 'yellow', 13)], 'a')
  const afterHuman = discardFromHand(initial, 'a', 'a-0')
  return { ...afterHuman, discard: [tile('discard-red-6', 'red', 6)] }
}

describe('Klasik Okey bilgisayar oyuncusu', () => {
  const okey = tile('okey', 'yellow', 1)

  it('seriye yakın taşı elde tutmak için daha yüksek potansiyel verir', () => {
    const hand = [tile('r4', 'red', 4), tile('r5', 'red', 5), tile('r12', 'red', 12)]
    expect(tilePotential(hand[0], hand, okey)).toBeGreaterThan(tilePotential(hand[2], hand, okey))
  })

  it('sahte okeyin bağlantı değerini okey yüzüne göre hesaplar', () => {
    const fake = { id: 'fake', color: 'yellow' as const, number: 0, isFakeJoker: true }
    const hand = [fake, tile('r2', 'yellow', 2), tile('r3', 'yellow', 3), tile('loose', 'black', 12)]
    expect(tilePotential(fake, hand, okey)).toBeGreaterThan(tilePotential(hand[3], hand, okey))
  })

  it('zor seviyede sahte okeyi gösterge değil gerçek okey yüzüyle değerlendirir', () => {
    const fake = { id: 'fake', color: 'yellow' as const, number: 0, isFakeJoker: true }
    const realOkey = tile('real-okey', 'red', 3)
    const indicator = tile('indicator', 'yellow', 7)
    const hand = [
      fake,
      tile('yellow-6', 'yellow', 6),
      tile('yellow-8', 'yellow', 8),
      tile('red-6', 'red', 6),
    ]
    expect(chooseBotDiscard(hand, realOkey, indicator, 'hard').id).toBe('fake')
  })

  it('gerçek okeyi atılacak taş olarak seçmez', () => {
    const wild = tile('wild', 'yellow', 1)
    const hand = [wild, tile('loose', 'black', 12), tile('loose-2', 'blue', 2)]
    expect(chooseBotDiscard(hand, okey).id).not.toBe('wild')
  })

  it('sahte okeyi gösterge yerine gerçek okey yüzüne göre değerlendirir', () => {
    const fake = { id: 'fake', color: 'yellow' as const, number: 0, isFakeJoker: true }
    const hand = [fake, tile('yellow-2', 'yellow', 2), tile('yellow-3', 'yellow', 3), tile('black-12', 'black', 12)]
    expect(tilePotential(fake, hand, okey)).toBeGreaterThan(tilePotential(hand[3], hand, okey))
  })

  it('sahte okeyi gösterge değil okey yüzüne göre elde tutar', () => {
    const fake = { id: 'fake', color: 'yellow' as const, number: 0, isFakeJoker: true }
    const hand = [fake, tile('yellow-2', 'yellow', 2), tile('yellow-3', 'yellow', 3), tile('black-2', 'black', 2)]
    expect(chooseBotDiscard(hand, okey).id).toBe('black-2')
  })

  it('kolay, orta ve zor seviyeler için hamle seçimini destekler', () => {
    const hand = [tile('r4', 'red', 4), tile('r5', 'red', 5), tile('r12', 'red', 12), tile('wild', 'yellow', 1)]
    expect(hand.map((item) => item.id)).toContain(chooseBotDiscard(hand, okey, undefined, 'easy').id)
    expect(chooseBotDiscard(hand, okey, undefined, 'medium').id).toBe('r12')
    expect(chooseBotDiscard(hand, okey, undefined, 'hard').id).toBe('r12')
  })

  it('bot sırası geldiğinde taş çekip bir taş atarak sırayı ilerletir', () => {
    const next = playBotTurn(stateWithDiscard(), 'bot', okey)
    expect(next.playerIds[next.currentPlayerIndex]).toBe('c')
    expect(next.hands[1].tiles).toHaveLength(14)
    expect(next.hasDrawn).toBe(false)
    expect(next.discard).toHaveLength(1)
    expect(next.discard[0].id).not.toBe('discard-red-6')
  })

  it('sırası gelmeyen bot için hamle üretmez', () => {
    expect(() => playBotTurn(stateWithDiscard(), 'c', okey)).toThrow('Sıra bu botta değil.')
  })

  it('ilk başlayan bot 15 taşından birini çekmeden atabilir', () => {
    const hands: PlayerHand[] = [
      { playerId: 'bot', tiles: Array.from({ length: 15 }, (_, i) => tile(`first-${i}`, 'red', i + 1)) },
      { playerId: 'b', tiles: Array.from({ length: 14 }, (_, i) => tile(`b-${i}`, 'blue', (i % 13) + 1)) },
      { playerId: 'c', tiles: Array.from({ length: 14 }, (_, i) => tile(`c-${i}`, 'black', (i % 13) + 1)) },
      { playerId: 'd', tiles: Array.from({ length: 14 }, (_, i) => tile(`d-${i}`, 'yellow', (i % 13) + 1)) },
    ]
    const initial = createGameState(hands, [tile('wall', 'yellow', 13)], 'bot')
    const next = playBotTurn(initial, 'bot', okey)
    expect(next.hands[0].tiles).toHaveLength(14)
    expect(next.playerIds[next.currentPlayerIndex]).toBe('b')
  })

  it('geçerli eli varsa kazandıran taşı atar ve oyunu bitirir', () => {
    const winningTiles = [
      tile('w-b1', 'blue', 1), tile('w-b2', 'blue', 2), tile('w-b3', 'blue', 3),
      tile('w-k4', 'black', 4), tile('w-k5', 'black', 5), tile('w-k6', 'black', 6),
      tile('w-r8', 'red', 8), tile('w-bl8', 'blue', 8), tile('w-y8', 'yellow', 8), tile('w-k8', 'black', 8),
      tile('w-r10', 'red', 10), tile('w-bl10', 'blue', 10), tile('w-k10', 'black', 10), tile('w-y10', 'yellow', 10),
    ]
    const hands: PlayerHand[] = [
      { playerId: 'bot', tiles: [...winningTiles, tile('extra', 'yellow', 12)] },
      ...['b', 'c', 'd'].map((id) => ({ playerId: id, tiles: Array.from({ length: 14 }, (_, i) => tile(`${id}-${i}`, 'black', (i % 13) + 1)) })),
    ]
    const indicator = tile('indicator', 'red', 5)
    const okeyTile = tile('okey', 'red', 6)
    const initial = createGameState(hands, [tile('wall', 'yellow', 13)], 'bot')
    const next = playBotTurn(initial, 'bot', okeyTile, indicator)
    expect(next.finished).toBe(true)
    expect(next.winnerId).toBe('bot')
    expect(next.hands[0].tiles).toHaveLength(14)
  })
})
