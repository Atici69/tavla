import { describe, expect, it } from 'vitest'
import { GAMES, gameIds, publicTables } from './registry'
import { playOut, seeded } from './core/types'

/** Her kayıtlı oyun için ortak sözleşme: masa altyapısı bu varsayımlara dayanır. */
describe.each(gameIds())('oyun sözleşmesi: %s', (id) => {
  const { module: game, info } = GAMES[id]
  it('açık masa kodları sunucunun kabul ettiği biçimde ve tekil', () => {
    const codes = publicTables(id)
    expect(codes).toHaveLength(8)
    for (const c of codes) expect(c).toMatch(/^[A-Z0-9]{6}$/)
    expect(new Set(codes).size).toBe(8)
    expect(info.help.length).toBeGreaterThan(2)
  })
  it.each(game.players)('%i oyunculu oyun botlarla biter; görünüm sırayı ve sonucu taşır', (players) => {
    const { state } = playOut(game, game.create(players, seeded(players * 31)), ['kolay', 'orta', 'zor'], seeded(players * 97), 60_000)
    const result = game.result(state)
    expect(result).not.toBeNull()
    expect(result!.scores).toHaveLength(players)
    expect(game.turn(state)).toBe(-1)
    for (const seat of [null, 0]) {
      const view = game.view(state, seat) as Record<string, unknown>
      expect(view).toHaveProperty('turn')
      expect(view).toHaveProperty('result')
    }
  })
  it('bozuk hamle biçimini reddeder', () => {
    expect(() => game.parse({ t: 'yok' })).toThrow()
    expect(() => game.parse(null)).toThrow()
  })
  it('sırası olmayan koltuğun hamlesini reddeder', () => {
    const s = game.create(game.players[0], seeded(5))
    const other = (game.turn(s) + 1) % game.players[0]
    expect(() => game.apply(s, other, game.bot(s, game.turn(s), 'orta', seeded(1)), seeded(2))).toThrow()
  })
})
