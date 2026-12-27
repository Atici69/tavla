import { describe, expect, it } from 'vitest'
import { playOut, seeded } from '../core/types'
import { domino, fullSet, key, pips, playable, type DominoState } from './rules'

const base = (patch: Partial<DominoState>): DominoState => ({ players: 2, hands: [[], []], boneyard: [], line: [], ends: null, turn: 0, passes: 0, opening: null, result: null, ...patch })

describe('domino', () => {
  it('28 taş, her oyuncuya 7, kalanı yığında; en büyük çifti olan başlar ve onu oynamak zorundadır', () => {
    expect(fullSet()).toHaveLength(28)
    const s = domino.create(2, seeded(1))
    expect(s.hands.map((h) => h.length)).toEqual([7, 7])
    expect(s.boneyard).toHaveLength(14)
    expect(playable(s, s.turn)).toEqual([{ tile: s.opening, side: 'R' }])
    expect(s.hands[s.turn].some((t) => key(t) === s.opening)).toBe(true)
  })

  it('uca uyan taş konur ve uçlar güncellenir; uymayan taş reddedilir', () => {
    const s = base({ hands: [[[3, 5], [1, 1]], [[2, 2]]], ends: [5, 6] })
    const after = domino.apply(s, 0, { t: 'play', tile: '3-5', side: 'L' }, Math.random)
    expect(after.ends).toEqual([3, 6])
    expect(() => domino.apply(s, 0, { t: 'play', tile: '1-1', side: 'R' }, Math.random)).toThrow('konamaz')
    expect(() => domino.apply(s, 1, { t: 'draw' }, Math.random)).toThrow('Sıra')
  })

  it('oynayamayan çeker, yığın boşsa pas geçer; herkes pas geçince el kapanır ve az puanlı kazanır', () => {
    let s = base({ hands: [[[0, 0]], [[1, 2]]], boneyard: [], ends: [5, 6] })
    expect(() => domino.apply(s, 0, { t: 'draw' }, Math.random)).toThrow('kalmadı')
    s = domino.apply(s, 0, { t: 'pass' }, Math.random)
    s = domino.apply(s, 1, { t: 'pass' }, Math.random)
    expect(s.result).toEqual({ winners: [0], scores: [3, 0], reason: 'Kapandı' })
  })

  it('elini bitiren kazanır ve rakiplerin taş toplamını alır', () => {
    const s = domino.apply(base({ hands: [[[6, 4]], [[1, 2], [3, 3]]], ends: [4, 1] }), 0, { t: 'play', tile: '4-6', side: 'L' }, Math.random)
    expect(s.result).toEqual({ winners: [0], scores: [9, 0], reason: 'Elini bitirdi' })
  })

  it('izleyici ve rakip başkasının elini göremez', () => {
    const s = domino.create(3, seeded(2))
    const v = domino.view(s, null) as { hand: unknown[]; hands: unknown }
    expect(v.hand).toEqual([])
    expect(v.hands).toBeNull()
  })

  it('botlar her seviyede eli kurallara uygun bitirir; taş sayısı korunur', () => {
    for (let seed = 1; seed <= 30; seed += 1) {
      const players = 2 + (seed % 3)
      const start = domino.create(players, seeded(seed))
      const { state } = playOut(domino, start, ['kolay', 'orta', 'zor'], seeded(seed + 100))
      expect(state.result).not.toBeNull()
      const total = state.hands.flat().length + state.boneyard.length + state.line.length
      expect(total).toBe(28)
      expect(pips(state.hands.flat())).toBeGreaterThanOrEqual(0)
    }
  })
})
