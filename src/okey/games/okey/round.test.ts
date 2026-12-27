import { describe, expect, it } from 'vitest'
import type { PlayerHand, Tile } from './types'
import { createGameState } from './turns'
import { advanceBotsUntilPlayer } from './round'

const tile = (id: string, number: number): Tile => ({
  id, color: 'red', number, isFakeJoker: false,
})

describe('Bilgisayar turlarını otomatik ilerletme', () => {
  it('üç botun turunu oynatıp insan oyuncuya sıra verir', () => {
    const hands: PlayerHand[] = [
      { playerId: 'bot-1', tiles: Array.from({ length: 15 }, (_, i) => tile(`a-${i}`, i + 1)) },
      { playerId: 'bot-2', tiles: Array.from({ length: 14 }, (_, i) => tile(`b-${i}`, i + 1)) },
      { playerId: 'bot-3', tiles: Array.from({ length: 14 }, (_, i) => tile(`c-${i}`, i + 1)) },
      { playerId: 'human', tiles: Array.from({ length: 14 }, (_, i) => tile(`h-${i}`, i + 1)) },
    ]
    const state = createGameState(hands, Array.from({ length: 48 }, (_, i) => tile(`wall-${i}`, (i % 13) + 1)), 'bot-1')
    const next = advanceBotsUntilPlayer(state, 'human', tile('okey', 13))
    expect(next.playerIds[next.currentPlayerIndex]).toBe('human')
    expect(next.hands.slice(0, 3).every((hand) => hand.tiles.length === 14)).toBe(true)
    expect(next.hands[3].tiles).toHaveLength(14)
    expect(next.hasDrawn).toBe(false)
    expect(state.hands[0].tiles).toHaveLength(15)
  })

  it('insan oyuncunun sırası zaten geldiyse durumu değiştirmez', () => {
    const hands: PlayerHand[] = [
      { playerId: 'human', tiles: Array.from({ length: 15 }, (_, i) => tile(`h-${i}`, i + 1)) },
      ...['b', 'c', 'd'].map((id) => ({
        playerId: id,
        tiles: Array.from({ length: 14 }, (_, i) => tile(`${id}-${i}`, i + 1)),
      })),
    ]
    const state = createGameState(hands, [tile('wall', 1)], 'human')
    expect(advanceBotsUntilPlayer(state, 'human', tile('okey', 13))).toBe(state)
  })

  it('bilinmeyen insan oyuncuyu reddeder', () => {
    const hands: PlayerHand[] = [
      { playerId: 'bot', tiles: Array.from({ length: 15 }, (_, i) => tile(`a-${i}`, i + 1)) },
      ...['b', 'c', 'd'].map((id) => ({
        playerId: id,
        tiles: Array.from({ length: 14 }, (_, i) => tile(`${id}-${i}`, i + 1)),
      })),
    ]
    const state = createGameState(hands, [tile('wall', 1)], 'bot')
    expect(() => advanceBotsUntilPlayer(state, 'missing', tile('okey', 13))).toThrow('İnsan oyuncu masada bulunamadı.')
  })
  it('bot kazandığında insan oyuncuya geçmeden tur akışını bitirir', () => {
    const winningTiles = [
      tile('w-b1', 1), tile('w-b2', 2), tile('w-b3', 3),
      { ...tile('w-k4', 4), color: 'black' as const },
      { ...tile('w-k5', 5), color: 'black' as const },
      { ...tile('w-k6', 6), color: 'black' as const },
      { ...tile('w-r8', 8), color: 'red' as const },
      { ...tile('w-bl8', 8), color: 'blue' as const },
      { ...tile('w-y8', 8), color: 'yellow' as const },
      { ...tile('w-k8', 8), color: 'black' as const },
      { ...tile('w-r10', 10), color: 'red' as const },
      { ...tile('w-bl10', 10), color: 'blue' as const },
      { ...tile('w-k10', 10), color: 'black' as const },
      { ...tile('w-y10', 10), color: 'yellow' as const },
    ]
    const hands: PlayerHand[] = [
      { playerId: 'bot', tiles: [...winningTiles, { ...tile('extra', 12), color: 'yellow' as const }] },
      ...['b', 'c', 'human'].map((id) => ({
        playerId: id,
        tiles: Array.from({ length: 14 }, (_, i) => ({ ...tile(`${id}-${i}`, (i % 13) + 1), color: 'blue' as const })),
      })),
    ]
    const indicator = { ...tile('indicator', 5), color: 'red' as const }
    const okey = { ...tile('okey', 6), color: 'red' as const }
    const state = createGameState(hands, [tile('wall', 1)], 'bot')
    const next = advanceBotsUntilPlayer(state, 'human', okey, 3, indicator)
    expect(next.finished).toBe(true)
    expect(next.winnerId).toBe('bot')
  })

})
