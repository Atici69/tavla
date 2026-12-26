import { describe, expect, it } from 'vitest'
import {
  applyBackgammonMove,
  createBackgammonState,
  finishBackgammonTurn,
  getLegalMovesForDie,
  getLegalNextMoves,
  getLegalTurnSequences,
  getBackgammonResult,
  rollBackgammonDice,
} from './engine'

describe('Tavla oyun motoru', () => {
  it('standart başlangıç diziliminde iki oyuncuya 15 pul verir', () => {
    const state = createBackgammonState()
    const count = (player: 'white' | 'black') =>
      state.points.reduce((sum, point) => sum + (point.owner === player ? point.count : 0), 0)
    expect(count('white')).toBe(15)
    expect(count('black')).toBe(15)
    expect(state.points).toHaveLength(24)
  })

  it('zar atışında çift gelirse dört hamle hakkı verir', () => {
    const state = rollBackgammonDice(createBackgammonState(), () => 0.5)
    expect(state.dice).toEqual([4, 4, 4, 4])
  })

  it('rakibin iki veya daha fazla pulu olan kapıya girişi engeller', () => {
    const state = createBackgammonState()
    state.dice = [1]
    state.bar.white = 1
    state.points[0] = { owner: 'black', count: 2 }
    expect(getLegalMovesForDie(state, 'white', 1)).toEqual([])
  })

  it('kırık pulun önce bara girmesini zorunlu kılar', () => {
    const state = createBackgammonState()
    state.dice = [1]
    state.bar.white = 1
    const moves = getLegalMovesForDie(state, 'white', 1)
    expect(moves.every((move) => move.from === 'bar')).toBe(true)
  })

  it('tek rakip pulunu kırıp rakibi bara gönderir', () => {
    const state = createBackgammonState()
    state.dice = [1]
    state.points[0] = { owner: 'white', count: 1 }
    state.points[1] = { owner: 'black', count: 1 }
    const next = applyBackgammonMove(state, { from: 0, to: 1, die: 1 })
    expect(next.bar.black).toBe(1)
    expect(next.points[1]).toEqual({ owner: 'white', count: 1 })
  })

  it('iki zarı da kullanabilen en uzun hamle dizilerini üretir', () => {
    const state = createBackgammonState()
    state.dice = [1, 2]
    const sequences = getLegalTurnSequences(state)
    expect(sequences.length).toBeGreaterThan(0)
    expect(sequences.every((sequence) => sequence.length === 2)).toBe(true)
    expect(getLegalNextMoves(state).length).toBeGreaterThan(0)
  })

  it('zorunlu hamle dizisinin dışında kalan hamleyi reddeder', () => {
    const state = createBackgammonState()
    state.dice = [1, 2]
    const legal = getLegalNextMoves(state)
    expect(() => applyBackgammonMove(state, { from: 0, to: 1, die: 6 })).toThrow()
    expect(legal.every((move) => move.die === 1 || move.die === 2)).toBe(true)
  })

  it('yalnızca bir zar kullanılabiliyorsa yüksek zarı zorunlu tutar', () => {
    const state = createBackgammonState()
    state.points = Array.from({ length: 24 }, () => ({ owner: null, count: 0 }))
    state.points[23] = { owner: 'white', count: 1 }
    state.borneOff.white = 14
    state.dice = [1, 2]
    const legal = getLegalNextMoves(state)
    expect(legal).toEqual([{ from: 23, to: 'off', die: 2 }])
    expect(() => applyBackgammonMove(state, { from: 23, to: 'off', die: 1 })).toThrow()
    expect(applyBackgammonMove(state, { from: 23, to: 'off', die: 2 }).winner).toBe('white')
  })

  it('rakip en az bir pul toplamışsa tek oyun puanı verir', () => {
    const state = createBackgammonState()
    state.winner = 'white'
    state.borneOff.black = 1
    expect(getBackgammonResult(state, 4)).toMatchObject({
      type: 'single', multiplier: 1, points: 4,
    })
  })

  it('rakip pul toplamadan ve kazananın iç sahasında pulu kalmadan bitirirse mars puanı verir', () => {
    const state = createBackgammonState()
    state.winner = 'white'
    state.points = Array.from({ length: 24 }, () => ({ owner: null, count: 0 }))
    state.points[8] = { owner: 'black', count: 2 }
    expect(getBackgammonResult(state, 3)).toMatchObject({
      type: 'gammon', multiplier: 2, points: 6,
    })
  })

  it('rakibin pulu barda veya kazananın iç sahasındaysa katmerli mars verir', () => {
    const onBar = createBackgammonState()
    onBar.winner = 'white'
    onBar.bar.black = 1
    expect(getBackgammonResult(onBar, 2)).toMatchObject({
      type: 'backgammon', multiplier: 3, points: 6,
    })

    const inWinnerHome = createBackgammonState()
    inWinnerHome.winner = 'white'
    inWinnerHome.points[20] = { owner: 'black', count: 1 }
    expect(getBackgammonResult(inWinnerHome, 2)?.type).toBe('backgammon')
  })

  it('kullanılabilir hamle varken turu bitirmeyi reddeder', () => {
    const state = createBackgammonState()
    state.dice = [1]
    expect(() => finishBackgammonTurn(state)).toThrow()
  })

  it('kullanılabilir hamle kalmadığında sırayı değiştirir', () => {
    const state = createBackgammonState()
    state.dice = [1]
    state.bar.white = 1
    state.points[0] = { owner: 'black', count: 2 }
    const next = finishBackgammonTurn(state)
    expect(next.currentPlayer).toBe('black')
    expect(next.dice).toEqual([])
  })
})
