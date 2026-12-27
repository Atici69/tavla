import { describe, expect, it } from 'vitest'
import { applyMoveUnchecked, getLegalTurnSequences } from './engine'
import { TUTORIAL } from './tutorial'

describe('etkileşimli ders', () => {
  it('her adım başta tamamlanmamıştır ve kurala uygun bir hamle dizisiyle tamamlanabilir', () => {
    for (const step of TUTORIAL) {
      expect(step.done(step.state), step.id).toBe(false)
      const sequences = getLegalTurnSequences(step.state)
      const solvable = sequences.some((sequence) => {
        let state = step.state
        for (const move of sequence) {
          state = applyMoveUnchecked(state, move)
          if (step.done(state)) return true
        }
        return false
      })
      expect(solvable, step.id).toBe(true)
    }
  })

  it('her adımda iki tarafın pul sayısı 15', () => {
    for (const step of TUTORIAL) {
      for (const player of ['white', 'black'] as const) {
        const s = step.state
        const total = s.points.reduce((n, p) => n + (p.owner === player ? p.count : 0), 0) + s.bar[player] + s.borneOff[player]
        expect(total, `${step.id} ${player}`).toBe(15)
      }
    }
  })
})
