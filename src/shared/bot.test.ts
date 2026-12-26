import { describe, expect, it } from 'vitest'
import { applyBackgammonMove, createBackgammonState, getLegalTurnSequences } from './engine'
import { chooseBackgammonTurn } from './bot'

describe('Tavla bilgisayar rakibi', () => {
  it('yalnızca oyun motorunun ürettiği yasal tam tur dizilerinden seçim yapar', () => {
    const state = createBackgammonState()
    state.dice = [1, 2]
    const chosen = chooseBackgammonTurn(state, 'medium', () => 0)
    expect(getLegalTurnSequences(state)).toContainEqual(chosen)
    let next = state
    for (const move of chosen) next = applyBackgammonMove(next, move)
    expect(next.dice.length).toBe(0)
  })

  it('kolay seviyede verilen rastgelelikle tekrar edilebilir seçim yapar', () => {
    const state = createBackgammonState()
    state.dice = [1, 2]
    expect(chooseBackgammonTurn(state, 'easy', () => 0)).toEqual(
      getLegalTurnSequences(state)[0],
    )
  })


  it('orta seviye uygun olduğunda pul toplamayı tercih eder', () => {
    const state = createBackgammonState()
    state.points = Array.from({ length: 24 }, () => ({ owner: null, count: 0 }))
    state.points[18] = { owner: 'white', count: 1 }
    state.points[23] = { owner: 'white', count: 1 }
    state.borneOff.white = 13
    state.dice = [1]
    expect(chooseBackgammonTurn(state, 'medium')).toEqual([
      { from: 23, to: 'off', die: 1 },
    ])
  })

  it('orta seviye güvenli fırsat varken rakibin açık pulunu kırmayı tercih eder', () => {
    const state = createBackgammonState()
    state.points = Array.from({ length: 24 }, () => ({ owner: null, count: 0 }))
    state.points[0] = { owner: 'white', count: 1 }
    state.points[5] = { owner: 'white', count: 1 }
    state.points[1] = { owner: 'black', count: 1 }
    state.dice = [1]
    expect(chooseBackgammonTurn(state, 'medium')).toEqual([
      { from: 0, to: 1, die: 1 },
    ])
  })

  it('tek yasal dizi olduğunda tüm seviyelerde onu seçer', () => {
    const state = createBackgammonState()
    state.points = Array.from({ length: 24 }, () => ({ owner: null, count: 0 }))
    state.points[23] = { owner: 'white', count: 1 }
    state.borneOff.white = 14
    state.dice = [1, 2]
    expect(chooseBackgammonTurn(state, 'hard')).toEqual([{ from: 23, to: 'off', die: 2 }])
  })
})
