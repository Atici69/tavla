import { describe, expect, it } from 'vitest'
import { bonusFor, freshDaily, levelOf, newYearState, settleQuests, spinIndex, weekOf, WHEEL, xpForLevel, yesterdayOf } from './rewards'

describe('ödüller', () => {
  it('günlük bonus her gün artar, 7. günde 5000 olur ve orada kalır', () => {
    expect([1, 2, 3, 7, 12].map(bonusFor)).toEqual([1000, 1500, 2000, 5000, 5000])
    expect(yesterdayOf('2027-01-01')).toBe('2026-12-31')
  })
  it('hafta pazartesi başlar (Türkiye saati)', () => {
    expect(weekOf(Date.UTC(2026, 11, 27, 12))).toBe('2026-12-21') // pazar
    expect(weekOf(Date.UTC(2026, 11, 27, 21, 30))).toBe('2026-12-28') // İstanbul'da pazartesi
  })
  it('çark her dilimi verebilir ve küçük ödüller daha sık', () => {
    expect(spinIndex(0)).toBe(0)
    expect(spinIndex(0.9999)).toBe(WHEEL.length - 1)
    const counts = WHEEL.map(() => 0)
    for (let i = 0; i < 1000; i += 1) counts[spinIndex(i / 1000)] += 1
    expect(counts[0]).toBeGreaterThan(counts[WHEEL.length - 1])
  })
  it('görev ödülü bir kez verilir', () => {
    const d = freshDaily('2026-12-27')
    d.hands = 3
    expect(settleQuests(d, 0)).toBe(500)
    expect(settleQuests(d, 0)).toBe(0)
    d.wins = 1
    expect(settleQuests(d, 12)).toBe(1750)
    expect(freshDaily('2026-12-28', d).hands).toBe(0)
  })
  it('seviye eşikleri tutarlı', () => {
    expect(levelOf(0)).toBe(1)
    expect(levelOf(xpForLevel(2))).toBe(2)
    expect(levelOf(xpForLevel(5) - 1)).toBe(4)
  })
  it('yılbaşı hediyesi yalnız 31 Aralık ve 1 Ocak açık', () => {
    expect(newYearState(Date.UTC(2026, 11, 30, 12)).giftOpen).toBe(false)
    expect(newYearState(Date.UTC(2026, 11, 30, 12)).theme).toBe(true)
    expect(newYearState(Date.UTC(2026, 11, 30, 21, 30)).giftOpen).toBe(true)
    expect(newYearState(Date.UTC(2027, 0, 1, 20, 59)).giftOpen).toBe(true)
    expect(newYearState(Date.UTC(2027, 0, 1, 21, 1)).giftOpen).toBe(false)
  })
})
