import { describe, expect, it } from 'vitest'
import type { PlayerHand, Tile } from './types'
import {
  createGameState,
  discardFromHand,
  drawFromDiscard,
  drawFromWall,
} from './turns'

const tile = (id: string): Tile => ({
  id,
  color: 'red',
  number: 1,
  isFakeJoker: false,
})

function fixture() {
  const hands: PlayerHand[] = [
    { playerId: 'a', tiles: Array.from({ length: 15 }, (_, i) => tile(`a-${i}`)) },
    { playerId: 'b', tiles: Array.from({ length: 14 }, (_, i) => tile(`b-${i}`)) },
    { playerId: 'c', tiles: Array.from({ length: 14 }, (_, i) => tile(`c-${i}`)) },
    { playerId: 'd', tiles: Array.from({ length: 14 }, (_, i) => tile(`d-${i}`)) },
  ]
  return createGameState(hands, [tile('wall-1'), tile('wall-2')], 'a')
}

describe('Klasik Okey tur yönetimi', () => {
  it('ilk oyuncuyu 15 taşla ve taş atma sırasıyla başlatır', () => {
    const state = fixture()
    expect(state.playerIds[state.currentPlayerIndex]).toBe('a')
    expect(state.hands[0].tiles).toHaveLength(15)
    expect(state.hasDrawn).toBe(true)
  })

  it('ilk oyuncunun taş çekmeden atmasına izin verir ve sırayı ilerletir', () => {
    const state = fixture()
    const next = discardFromHand(state, 'a', 'a-0')
    expect(next.hands[0].tiles).toHaveLength(14)
    expect(next.discard.map((item) => item.id)).toEqual(['a-0'])
    expect(next.playerIds[next.currentPlayerIndex]).toBe('b')
    expect(next.hasDrawn).toBe(false)
    expect(state.hands[0].tiles).toHaveLength(15)
  })

  it('sıradaki oyuncunun ortadan taş çekip atmasını yönetir', () => {
    const afterFirst = discardFromHand(fixture(), 'a', 'a-0')
    const drawn = drawFromWall(afterFirst, 'b')
    expect(drawn.hands[1].tiles).toHaveLength(15)
    expect(drawn.wall).toHaveLength(1)
    const next = discardFromHand(drawn, 'b', 'wall-1')
    expect(next.hands[1].tiles).toHaveLength(14)
    expect(next.discard.at(-1)?.id).toBe('wall-1')
    expect(next.playerIds[next.currentPlayerIndex]).toBe('c')
  })

  it('önceki oyuncunun attığı taşı almayı destekler', () => {
    const afterFirst = discardFromHand(fixture(), 'a', 'a-0')
    const drawn = drawFromDiscard(afterFirst, 'b')
    expect(drawn.hands[1].tiles.some((item) => item.id === 'a-0')).toBe(true)
    expect(drawn.discard).toHaveLength(0)
  })

  it('sırası olmayan oyuncunun hamlesini reddeder', () => {
    expect(() => drawFromWall(fixture(), 'b')).toThrow('Sıra bu oyuncuda değil.')
  })

  it('aynı turda ikinci kez taş çekilmesini engeller', () => {
    const afterFirst = discardFromHand(fixture(), 'a', 'a-0')
    const drawn = drawFromWall(afterFirst, 'b')
    expect(() => drawFromDiscard(drawn, 'b')).toThrow('Bu tur zaten taş çekildi.')
  })

  it('atılacak taş oyuncunun elinde değilse işlemi reddeder', () => {
    expect(() => discardFromHand(fixture(), 'a', 'not-in-hand')).toThrow('Atılacak taş oyuncunun elinde bulunamadı.')
  })


  it('gerçek okey atarak bitişte ceza puanlarını ikiye katlar', () => {
    const state = fixture()
    const winningOkey = { id: 'winning-okey', color: 'blue' as const, number: 8, isFakeJoker: false }
    state.hands[0].tiles[0] = winningOkey
    const next = discardFromHand(state, 'a', winningOkey.id, true, winningOkey)
    expect(next.result).toEqual({
      winnerId: 'a',
      finishType: 'okey',
      penalties: { a: 0, b: 4, c: 4, d: 4 },
    })
  })

  it('kazanan oyuncu masada değilse sonuç üretmez', async () => {
    const { calculateOkeyRoundResult } = await import('./turns')
    expect(() => calculateOkeyRoundResult(['a', 'b', 'c', 'd'], 'x', tile('finish'), tile('okey'))).toThrow()
  })

  it('oyuncu ve el verileri önceki durumdan bağımsız kopyalanır', () => {
    const state = fixture()
    const next = discardFromHand(state, 'a', 'a-0')
    expect(state.discard).toHaveLength(0)
    expect(state.hands[0].tiles).toHaveLength(15)
    expect(next.hands[0].tiles).toHaveLength(14)
  })
  it('kazanan oyuncuyu kaydeder ve oyunu bitirir', () => {
    const next = discardFromHand(fixture(), 'a', 'a-0', true, { id: 'okey', color: 'blue', number: 8, isFakeJoker: false })
    expect(next.finished).toBe(true)
    expect(next.winnerId).toBe('a')
    expect(next.result).toEqual({
      winnerId: 'a',
      finishType: 'normal',
      penalties: { a: 0, b: 2, c: 2, d: 2 },
    })
    expect(() => drawFromWall(next, 'b')).toThrow('Oyun sona erdi.')
  })

})
