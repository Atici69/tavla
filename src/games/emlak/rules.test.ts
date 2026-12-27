import { describe, expect, it } from 'vitest'
import { playOut, seeded } from '../core/types'
import { BOARD } from './board'
import { buildable, emlak, rentOf, worth, type EmlakState } from './rules'

/** İki zarı istenen değerle atan rastgele sayı. */
const dice = (a: number, b: number) => { const v = [(a - 1) / 6 + 0.01, (b - 1) / 6 + 0.01]; let i = 0; return () => v[i++ % 2] }
const fresh = (): EmlakState => emlak.create(2, seeded(1))

describe('emlak ustası', () => {
  it('tahtada 40 kare, 22 arsa ve 4 ulaşım var', () => {
    expect(BOARD).toHaveLength(40)
    expect(BOARD.filter((b) => b.kind === 'arsa')).toHaveLength(22)
    expect(BOARD.filter((b) => b.kind === 'ulasim')).toHaveLength(4)
  })

  it('zarla ilerler, boş arsada satın alma sorulur, alınca para düşer', () => {
    let s = emlak.apply(fresh(), 0, { t: 'roll' }, dice(1, 4)) // 5: Trabzon
    expect(s.pos[0]).toBe(5)
    expect(s.phase).toBe('satinal')
    s = emlak.apply(s, 0, { t: 'buy' }, Math.random)
    expect(s.owner[5]).toBe(0)
    expect(s.cash[0]).toBe(1500 - 100)
    s = emlak.apply(s, 0, { t: 'end' }, Math.random)
    expect(s.turn).toBe(1)
  })

  it('başkasının arsasına gelen kira öder; bölgenin tamamı sahibindeyse kira iki kat', () => {
    let s = fresh()
    s = { ...s, owner: s.owner.map((_, i) => (i === 5 ? 0 : null)), turn: 1 }
    expect(rentOf(s, 5, 0)).toBe(10)
    const full = { ...s, owner: s.owner.map((o, i) => (i === 5 || i === 7 || i === 8 ? 0 : o)) }
    expect(rentOf(full, 5, 0)).toBe(20)
    const after = emlak.apply(full, 1, { t: 'roll' }, dice(2, 3))
    expect(after.cash).toEqual([1520, 1480])
  })

  it('ev yalnızca bölgenin tamamı sahibindeyse ve dengeli dikilir', () => {
    let s = fresh()
    s = { ...s, owner: s.owner.map((_, i) => (i === 1 ? 0 : null)), phase: 'yonet' }
    expect(buildable(s, 0)).toEqual([])
    s = { ...s, owner: s.owner.map((o, i) => (i === 2 ? 0 : o)) }
    expect(buildable(s, 0)).toEqual([1, 2])
    s = emlak.apply(s, 0, { t: 'build', square: 1 }, Math.random)
    expect(buildable(s, 0)).toEqual([2])
    expect(() => emlak.apply(s, 0, { t: 'build', square: 1 }, Math.random)).toThrow('dikilemez')
  })

  it('borcunu ödeyemeyen önce evini, sonra arsasını satar, yetmezse iflas eder ve oyun biter', () => {
    let s = fresh()
    s = { ...s, cash: [10, 1500], owner: s.owner.map((_, i) => (i === 38 || i === 39 ? 1 : i === 1 ? 0 : null)), houses: s.houses.map((_, i) => (i === 38 || i === 39 ? 5 : 0)), pos: [35, 0] }
    s = emlak.apply(s, 0, { t: 'roll' }, dice(1, 2)) // 38: Nişantaşı, otelli
    expect(s.out[0]).toBe(true)
    expect(s.result?.winners).toEqual([1])
  })

  it('vergi festival kumbarasına gider, Festival karesine gelen alır', () => {
    let s = { ...fresh(), pos: [5, 0] }
    s = emlak.apply(s, 0, { t: 'roll' }, dice(2, 2)) // 9: Emlak Vergisi (çift attı)
    expect(s.pot).toBe(200)
    s = emlak.apply(s, 0, { t: 'end' }, Math.random)
    expect(s.turn).toBe(0) // çift: tekrar atar
    s = emlak.apply(s, 0, { t: 'roll' }, dice(5, 6)) // 20: Festival
    expect(s.cash[0]).toBe(1500 - 200 + 200)
    expect(s.pot).toBe(0)
  })

  it('botlar oyunu tur sınırı içinde bitirir; para hiç eksiye düşmez', () => {
    for (let seed = 1; seed <= 12; seed += 1) {
      const players = 2 + (seed % 3)
      const { state } = playOut(emlak, emlak.create(players, seeded(seed)), ['kolay', 'orta', 'zor', 'zor'], seeded(seed * 13), 50_000)
      expect(state.result).not.toBeNull()
      for (const c of state.cash) expect(c).toBeGreaterThanOrEqual(0)
      expect(state.result!.winners.every((w) => !state.out[w])).toBe(true)
      expect(worth(state, state.result!.winners[0] ?? 0)).toBeGreaterThanOrEqual(0)
    }
  })
})
