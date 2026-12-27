import { describe, expect, it } from 'vitest'
import { apply, botTurn, createMatch, viewFor, type Kind } from './match'
import { arrangeSeries, layout, rackGroups } from './arrange'

describe('masa akışı', () => {
  it.each(['okey', '101'] as Kind[])('%s: botlar eli her zaman kapatır', (kind) => {
    for (let game = 0; game < 8; game += 1) {
      let match = createMatch(kind)
      for (let turn = 0; turn < 200 && !match.game.finished; turn += 1) match = botTurn(match)
      expect(match.game.finished).toBe(true)
      expect(viewFor(match, 0).result).not.toBeNull()
    }
  }, 60000)

  it('seri diz tüm taşları korur', () => {
    const view = viewFor(createMatch('101'), 0)
    const { groups, rest } = arrangeSeries(view.hand, view.okey, false)
    const slots = layout(groups, rest, 14)
    expect(slots.filter(Boolean)).toHaveLength(view.hand.length)
    expect(rackGroups(slots, view.hand, 14).flat()).toHaveLength(view.hand.length)
  })

  it('sırası olmayan oyuncu hamle yapamaz', () => {
    const match = createMatch('okey')
    expect(() => apply(match, 1, { type: 'drawWall' })).toThrow()
  })
})
