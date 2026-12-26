import { describe, expect, it } from 'vitest'
import { act, emptyRoom, join, statsBetween } from './room'
import { getLegalNextMoves } from './engine'

const seq = (...v: number[]) => { let i = 0; return () => v[i++ % v.length] }
const full = () => join(join(emptyRoom(), 'a'.repeat(16), 'Ali', seq(0.9, 0.1)).room, 'b'.repeat(16), 'Veli', seq(0.9, 0.1)).room

describe('online oda', () => {
  it('ikinci oyuncu gelince oyun açılış zarıyla başlar', () => {
    const room = full()
    expect(room.game?.currentPlayer).toBe('white')
    expect(room.game?.dice).toEqual([6, 1])
  })
  it('üçüncü kişiyi almaz, aynı oyuncu geri dönebilir', () => {
    expect(() => join(full(), 'c'.repeat(16), 'X', Math.random)).toThrow('dolu')
    expect(join(full(), 'b'.repeat(16), 'Veli', Math.random).seat).toBe('black')
  })
  it('sırası olmayan ve geçersiz hamle yapan reddedilir', () => {
    expect(() => act(full(), 'black', { type: 'roll' }, Math.random)).toThrow('Sıra')
    expect(() => act(full(), 'white', { type: 'move', move: { from: 0, to: 9, die: 6 } }, Math.random)).toThrow()
    expect(() => act(full(), 'white', { type: 'pass' }, Math.random)).toThrow()
  })
  it('iki zar oynanınca sıra rakibe geçer', () => {
    let room = full()
    for (let i = 0; i < 2; i += 1) room = act(room, 'white', { type: 'move', move: getLegalNextMoves(room.game!)[0] }, Math.random)
    expect(room.game?.currentPlayer).toBe('black')
    expect(room.game?.dice).toEqual([])
  })
  it('pes edince rakip puan alır, iki onayla rövanş başlar', () => {
    let room = act(full(), 'black', { type: 'resign' }, Math.random)
    expect(room.score.white).toBe(1)
    room = act(room, 'white', { type: 'rematch' }, Math.random)
    expect(room.game?.winner).toBe('white')
    room = act(room, 'black', { type: 'rematch' }, seq(0.1, 0.9))
    expect(room.game?.winner).toBeNull()
    expect(room.game?.currentPlayer).toBe('black')
  })
  it('rastgele oyunlar sonuna kadar oynanır ve pul sayısı korunur', () => {
    for (let g = 0; g < 15; g += 1) {
      let room = full()
      for (let step = 0; step < 3000 && !room.game!.winner; step += 1) {
        const game = room.game!
        const seat = game.currentPlayer
        const moves = getLegalNextMoves(game)
        room = act(room, seat, game.dice.length === 0 ? { type: 'roll' }
          : moves.length ? { type: 'move', move: moves[Math.floor(Math.random() * moves.length)] } : { type: 'pass' }, Math.random)
        for (const p of ['white', 'black'] as const) {
          const s = room.game!
          const onBoard = s.points.reduce((n, pt) => n + (pt.owner === p ? pt.count : 0), 0)
          expect(onBoard + s.bar[p] + s.borneOff[p]).toBe(15)
        }
      }
      expect(room.game!.winner).not.toBeNull()
      expect(room.score.white + room.score.black).toBeGreaterThan(0)
    }
  })
  it('masa, başlayan ve biten maçlar bir kez sayılır', () => {
    const first = join(emptyRoom(), 'a'.repeat(16), 'Ali', Math.random).room
    expect(statsBetween(undefined, first)).toEqual(['tables'])
    const playing = full()
    expect(statsBetween(first, playing)).toEqual(['started'])
    expect(statsBetween(playing, join(playing, 'b'.repeat(16), 'Veli', Math.random).room)).toEqual([])
    const over = act(playing, 'black', { type: 'resign' }, Math.random)
    expect(statsBetween(playing, over)).toEqual(['finished'])
    const oneVote = act(over, 'white', { type: 'rematch' }, Math.random)
    expect(statsBetween(over, oneVote)).toEqual([])
    expect(statsBetween(oneVote, act(oneVote, 'black', { type: 'rematch' }, Math.random))).toEqual(['started'])
  })
})
