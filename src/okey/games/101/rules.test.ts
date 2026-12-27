import { describe, expect, it } from 'vitest'
import { createGameState101, penalize101, required101 } from './state'
import { apply, botTurn, createMatch, PenaltyError, viewFor, type Match } from '../../shared/match'

const ids = ['a', 'b', 'c', 'd']

describe('101 kuralları', () => {
  it('katlamasız masada baraj hep 101 ve 5 çift', () => {
    const s = createGameState101(ids, 'a')
    expect(required101({ ...s, highest: { points: 133, pairs: 6, playerId: 'b' } })).toMatchObject({ points: 101, pairs: 5 })
  })
  it('katlamalı masada en yüksek açılışın bir fazlası gerekir', () => {
    const s = createGameState101(ids, 'a', Math.random, { folding: true })
    expect(required101(s)).toMatchObject({ points: 101, pairs: 5, by: null })
    expect(required101({ ...s, highest: { points: 133, pairs: 0, playerId: 'b' } })).toMatchObject({ points: 134, pairs: 5, by: 'b', best: 133 })
    expect(required101({ ...s, highest: { points: 0, pairs: 6, playerId: 'c' } })).toMatchObject({ points: 101, pairs: 7 })
  })
  it('ceza el sonu puanına eklenir', () => {
    const s = penalize101(penalize101(createGameState101(ids, 'a'), 'b'), 'b')
    expect(s.penalties?.b).toBe(202)
  })
  it('yardımsız masada hatalı açış 101 ceza yazar, yardımlıda yazmaz', () => {
    const tryOpen = (m: Match) => {
      const hand = viewFor(m, 0).hand
      return () => apply(m, 0, { type: 'open', melds: [hand.slice(0, 3).map((t) => t.id)] })
    }
    const unassisted = createMatch('101', { assisted: false })
    let caught: unknown
    try { tryOpen(unassisted)() } catch (error) { caught = error }
    // Rastgele üç taş nadiren geçerli bir per olur; olursa yine de 101'e ulaşmaz.
    expect(caught).toBeInstanceOf(PenaltyError)
    const penalized = (caught as PenaltyError).match
    expect(penalized.kind === '101' && penalized.game.penalties?.s0).toBe(101)
    const assisted = createMatch('101')
    expect(tryOpen(assisted)).toThrow()
    expect(viewFor(assisted, 0).rules).toMatchObject({ assisted: true, folding: false, needPoints: 101 })
  })

  it('botlar katlamalı masada eli takılmadan bitirir', () => {
    for (let game = 0; game < 3; game += 1) {
      let m = createMatch('101', { folding: true })
      for (let turn = 0; turn < 400 && !m.game.finished; turn += 1) m = botTurn(m)
      expect(m.game.finished).toBe(true)
    }
  }, 60000)
})

describe('puan tablosu ve eşli', () => {
  it('toplam puan eller boyunca birikir, takım puanı iki eşin toplamı', async () => {
    const { addTotals, teamScores } = await import('../../shared/match')
    const t = addTotals(addTotals(undefined, [0, 50, 202, 30]), [40, 0, 10, 202])
    expect(t).toEqual({ hands: 2, scores: [40, 50, 212, 232] })
    expect(teamScores(t.scores)).toEqual([252, 282])
  })
  it('eşli masa kuralı görünüme geçer', () => {
    expect(viewFor(createMatch('101', { partners: true }), 1).rules?.partners).toBe(true)
  })
})
