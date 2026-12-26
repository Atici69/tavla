import { describe, expect, it } from 'vitest'
import {
  applyGame,
  blankProfile,
  leaderboardRows,
  START_RATING,
  updatedRatings,
} from './profile'

describe('oyuncu profili ve puan', () => {
  it('eşit puanda kazanan puan alır, kaybeden aynı kadar verir', () => {
    const [winner, loser] = updatedRatings(1000, 1000)
    expect(winner).toBeGreaterThan(1000)
    expect(winner - 1000).toBe(1000 - loser)
  })

  it('güçlü oyuncu zayıfı yenersе az, zayıf oyuncu güçlüyü yenerse çok puan alır', () => {
    const [strongWins] = updatedRatings(1400, 1000)
    const [upset] = updatedRatings(1000, 1400)
    expect(strongWins - 1400).toBeLessThan(upset - 1000)
  })

  it('puan 100 tabanının altına düşmez', () => {
    const [, loser] = updatedRatings(1000, 100)
    expect(loser).toBe(100)
  })

  it('maç sonucu galibiyet, mağlubiyet ve puanı işler', () => {
    const winner = blankProfile('a'.repeat(16), 'Ali')
    const loser = blankProfile('b'.repeat(16), 'Veli')
    const [w, l] = applyGame(winner, loser, 4)
    expect(w.wins).toBe(1)
    expect(w.points).toBe(4)
    expect(w.rating).toBeGreaterThan(START_RATING)
    expect(l.losses).toBe(1)
    expect(l.points).toBe(0)
    expect(l.rating).toBeLessThan(START_RATING)
  })

  it('liderlik tablosu puana göre sıralanır, hiç oynamayanlar girmez', () => {
    const rows = leaderboardRows([
      { ...blankProfile('a'.repeat(16), 'Ali'), wins: 2, rating: 1020 },
      { ...blankProfile('b'.repeat(16), 'Veli'), wins: 1, rating: 1010 },
      blankProfile('c'.repeat(16), 'Hiç Oynamadı'),
      { ...blankProfile('d'.repeat(16), 'Can'), wins: 3, rating: 1050 },
    ])
    expect(rows.map((r) => r.name)).toEqual(['Can', 'Ali', 'Veli'])
  })
})
