import { describe, expect, it } from 'vitest'
import { playOut, seeded } from '../core/types'
import { kizma, moves, square, type KizmaState } from './rules'

const fixed = (n: number) => () => (n - 1) / 6 + 0.01
const base = (patch: Partial<KizmaState>): KizmaState => ({ players: 4, pawns: [[-1, -1, -1, -1], [-1, -1, -1, -1], [-1, -1, -1, -1], [-1, -1, -1, -1]], turn: 0, dice: null, tries: 0, sixes: 0, result: null, last: null, ...patch })

describe('kızma birader', () => {
  it('piyon yalnızca 6 ile çıkar; 6 atınca tekrar zar atılır', () => {
    let s = kizma.apply(base({}), 0, { t: 'roll' }, fixed(3))
    expect(s.turn).toBe(0) // hepsi evde, ikinci hak
    expect(s.tries).toBe(1)
    s = kizma.apply(s, 0, { t: 'roll' }, fixed(6))
    expect(moves(s, 0)).toEqual([0, 1, 2, 3])
    s = kizma.apply(s, 0, { t: 'move', pawn: 0 }, fixed(1))
    expect(s.pawns[0][0]).toBe(0)
    expect(s.turn).toBe(0)
    expect(s.dice).toBeNull()
  })

  it('hepsi evdeyken 3 kez 6 gelmezse sıra geçer', () => {
    let s = base({})
    for (let i = 0; i < 3; i += 1) s = kizma.apply(s, 0, { t: 'roll' }, fixed(2))
    expect(s.turn).toBe(1)
  })

  it('rakibin üstüne gelen onu başa gönderir', () => {
    // Koltuk 1'in piyonu, koltuk 0'ın 3 kare ilerisinde.
    const target = square(4, 0, 5)
    const p1 = (target - 10 + 40) % 40
    let s = base({ pawns: [[2, -1, -1, -1], [p1, -1, -1, -1], [-1, -1, -1, -1], [-1, -1, -1, -1]] })
    s = kizma.apply(s, 0, { t: 'roll' }, fixed(3))
    s = kizma.apply(s, 0, { t: 'move', pawn: 0 }, fixed(1))
    expect(s.pawns[1][0]).toBe(-1)
    expect(s.last?.captured).toBe(1)
  })

  it('kendi piyonunun üstüne ve bitiş evinin dışına çıkılmaz', () => {
    const s = base({ pawns: [[3, 5, 42, -1], ...base({}).pawns.slice(1)], dice: 2 })
    expect(moves(s, 0)).toEqual([1]) // 3+2=5 kendi piyonu, 42+2=44 evin dışı
  })

  it('bütün piyonlar eve girince oyun biter', () => {
    let s = base({ players: 2, pawns: [[40, 41, 42, 37], [-1, -1, -1, -1]] })
    s = kizma.apply(s, 0, { t: 'roll' }, fixed(6))
    s = kizma.apply(s, 0, { t: 'move', pawn: 3 }, fixed(1))
    expect(s.result?.winners).toEqual([0])
  })

  it('botlar oyunu kurallara uygun bitirir', () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const { state, moves: count } = playOut(kizma, kizma.create(2 + (seed % 3), seeded(seed)), ['kolay', 'orta', 'zor', 'orta'], seeded(seed * 7), 20000)
      expect(state.result, `tohum ${seed}, ${count} hamle`).not.toBeNull()
      for (const list of state.pawns) for (const p of list) expect(p).toBeLessThan(44)
    }
  })
})
