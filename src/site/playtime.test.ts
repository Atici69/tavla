import { describe, expect, it } from 'vitest'
import { addPlay, istanbulDay, nextTier, PLAY_TIERS } from './playtime'

const T0 = Date.UTC(2026, 11, 27, 9, 0, 0)

function play(minutes: number, stepSec = 10) {
  let state = undefined as ReturnType<typeof addPlay>['play'] | undefined
  let total = 0
  for (let t = stepSec; t <= minutes * 60; t += stepSec) {
    const r = addPlay(state, T0 + t * 1000, stepSec * 1000)
    state = r.play; total += r.award
  }
  return { state: state!, total }
}

describe('oynama süresi ödülü', () => {
  it('basamaklar artan sırada ve son basamak 100.000 çip', () => {
    for (let i = 1; i < PLAY_TIERS.length; i += 1) {
      expect(PLAY_TIERS[i].min).toBeGreaterThan(PLAY_TIERS[i - 1].min)
      expect(PLAY_TIERS[i].chips).toBeGreaterThan(PLAY_TIERS[i - 1].chips)
    }
    expect(PLAY_TIERS.at(-1)!.chips).toBe(100000)
  })
  it('1 dakikada 100, 5 dakikada toplam 600, 10 dakikada 1600 verir', () => {
    expect(play(1).total).toBe(100)
    expect(play(5).total).toBe(600)
    expect(play(10).total).toBe(1600)
  })
  it('bir basamak bir günde yalnızca bir kez verilir', () => {
    const { state } = play(2)
    const again = addPlay(state, T0 + 130_000, 10_000)
    expect(again.award).toBe(0)
  })
  it('iki sekmeden aynı anda gelen süre iki kez sayılmaz', () => {
    let s = addPlay(undefined, T0, 0).play
    s = addPlay(s, T0 + 30_000, 30_000).play
    s = addPlay(s, T0 + 30_500, 30_000).play // ikinci sekme aynı 30 saniyeyi bildiriyor
    expect(s.ms).toBe(30_500)
  })
  it('uzun aradan sonra en fazla 2 dakika sayar', () => {
    const s = addPlay(addPlay(undefined, T0, 0).play, T0 + 30 * 60_000, 30 * 60_000).play
    expect(s.ms).toBe(120_000)
  })
  it('ertesi gün sıfırlanır (Türkiye saati)', () => {
    const { state } = play(2)
    expect(istanbulDay(Date.UTC(2026, 11, 27, 20, 59))).toBe('2026-12-27')
    expect(istanbulDay(Date.UTC(2026, 11, 27, 21, 1))).toBe('2026-12-28')
    const next = addPlay(state, Date.UTC(2026, 11, 27, 21, 1), 10_000)
    expect(next.play.tier).toBe(0)
    expect(next.play.ms).toBe(10_000)
  })
  it('sonraki ödülü ve kalan süreyi verir', () => {
    expect(nextTier({ ms: 30_000, tier: 0 })).toEqual({ chips: 100, leftMs: 30_000 })
    expect(nextTier({ ms: 0, tier: PLAY_TIERS.length })).toBeNull()
  })
})
