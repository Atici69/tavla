import { describe, expect, it } from 'vitest'
import {
  applyGame, badgesOf, blankProfile, favouriteMode, isPublicId, mergeLeaderboard, publicIdOf, publicProfile, RECENT_SIZE,
} from './profile'

const a = () => blankProfile('a'.repeat(16), 'Ali')
const b = () => blankProfile('b'.repeat(16), 'Veli')

describe('profil ayrıntıları', () => {
  it('maç türü, mod, seri ve son maçlar işlenir', () => {
    const [w, l] = applyGame(a(), b(), 2, { kind: 'gammon', mode: 'quick', at: 1000 })
    expect(w.gammons).toBe(1)
    expect(w.streak).toBe(1)
    expect(w.bestStreak).toBe(1)
    expect(w.modes).toEqual({ quick: 1 })
    expect(w.recent?.[0]).toEqual({ at: 1000, opponent: 'Veli', won: true, points: 2, kind: 'gammon', mode: 'quick' })
    expect(l.streak).toBe(0)
    expect(l.recent?.[0]).toMatchObject({ opponent: 'Ali', won: false, points: 0 })
  })

  it('seri kaybedince sıfırlanır, en uzun seri kalır; son maç listesi sınırlıdır', () => {
    let ali = a()
    let veli = b()
    for (let i = 0; i < 3; i += 1) [ali, veli] = applyGame(ali, veli, 1, { kind: 'single', mode: 'friend', at: i })
    expect(ali.bestStreak).toBe(3)
    ;[veli, ali] = applyGame(veli, ali, 1, { kind: 'single', mode: 'friend', at: 9 })
    expect(ali.streak).toBe(0)
    expect(ali.bestStreak).toBe(3)
    for (let i = 0; i < 20; i += 1) [ali, veli] = applyGame(ali, veli, 1, { kind: 'single', mode: 'salon', at: 100 + i })
    expect(ali.recent).toHaveLength(RECENT_SIZE)
    expect(ali.recent?.[0].at).toBe(119)
    expect(favouriteMode(ali.modes)).toBe('salon')
  })

  it('ayrıntı verilmezse eski davranış aynen sürer', () => {
    const [w] = applyGame(a(), b(), 1)
    expect(w).toEqual({ ...a(), wins: 1, points: 1, rating: w.rating })
  })

  it('rozetler sayılardan hesaplanır', () => {
    const earned = (p: Parameters<typeof badgesOf>[0], extra = {}) => badgesOf(p, extra).filter((x) => x.earned).map((x) => x.id)
    expect(earned(a())).toEqual([])
    expect(earned({ ...a(), wins: 10, losses: 95, gammons: 1, bestStreak: 5, peak: 1210 }, { beatHardBot: true }))
      .toEqual(['ilk', 'on', 'mars', 'seri3', 'seri5', 'yuz', 'usta', 'bilgisayar'])
  })

  it('herkese açık kimlik anahtarı ele vermez ve sabittir', async () => {
    const id = await publicIdOf('a'.repeat(16))
    expect(isPublicId(id)).toBe(true)
    expect(id).toBe(await publicIdOf('a'.repeat(16)))
    expect(id).not.toBe(await publicIdOf('b'.repeat(16)))
    expect(id).not.toContain('aaaa')
  })

  it('herkese açık profilde anahtar ve maç listesi yoktur', () => {
    const [w] = applyGame(a(), b(), 1, { kind: 'single', mode: 'friend', at: 1 })
    const shown = publicProfile(w) as Record<string, unknown>
    expect(shown.token).toBeUndefined()
    expect(shown.recent).toBeUndefined()
    expect(shown.name).toBe('Ali')
  })

  it('liderlik önbelleği değişen oyuncuyu günceller ve sıralar', () => {
    const [w, l] = applyGame(a(), b(), 1)
    const cached = mergeLeaderboard([], [w, l])
    expect(cached.map((p) => p.name)).toEqual(['Ali', 'Veli'])
    const [w2, l2] = applyGame(l, w, 1)
    expect(mergeLeaderboard(cached, [w2, l2]).map((p) => p.name)).toEqual(['Veli', 'Ali'])
  })
})
