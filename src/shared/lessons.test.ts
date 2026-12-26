import { describe, expect, it } from 'vitest'
import lessons from '../../scripts/lessons.json'
import { applyBackgammonMove, createBackgammonState, getLegalNextMoves, type BackgammonPlayer, type BackgammonState } from './engine'

interface Scene {
  white?: Record<string, number>; black?: Record<string, number>; bar?: Partial<Record<BackgammonPlayer, number>>
  dice?: number[]; player?: string; moves?: (string | number)[][]
}

// The videos must not teach an illegal move: replay every animated move on the real engine.
describe('ders videoları', () => {
  for (const lesson of lessons) {
    it(`${lesson.title}: hamleler kurallara uygun`, () => {
      let state: BackgammonState = createBackgammonState()
      for (const scene of lesson.scenes as Scene[]) {
        if (scene.white || scene.black) {
          const points = Array.from({ length: 24 }, () => ({ owner: null as BackgammonPlayer | null, count: 0 }))
          const borneOff = { white: 0, black: 0 }
          for (const owner of ['white', 'black'] as const) {
            for (const [point, count] of Object.entries(scene[owner] ?? {})) {
              expect(points[Number(point)].owner).toBeNull()
              points[Number(point)] = { owner, count }
            }
            const total = Object.values(scene[owner] ?? {}).reduce((a, b) => a + b, 0) + (scene.bar?.[owner] ?? 0)
            expect(total).toBe(15)
          }
          state = { ...state, points, borneOff, bar: { white: 0, black: 0, ...scene.bar } }
        }
        if (!scene.moves) continue
        const dice = scene.dice!.length === 2 && scene.dice![0] === scene.dice![1] ? [...scene.dice!, ...scene.dice!] : [...scene.dice!]
        state = { ...state, dice, currentPlayer: (scene.player ?? 'white') as BackgammonPlayer }
        for (const [from, to] of scene.moves) {
          const move = getLegalNextMoves(state).find((m) => m.from === from && m.to === to)
          expect(move, `${from} -> ${to}`).toBeDefined()
          state = applyBackgammonMove(state, move!)
        }
      }
    })
  }
})
