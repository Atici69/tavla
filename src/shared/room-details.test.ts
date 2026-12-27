import { describe, expect, it } from 'vitest'
import { act, emptyRoom, join, normalizeRoom, outcomeKind, resultBetween, viewFor, type RoomData } from './room'
import { getLegalNextMoves } from './engine'

const seq = (...v: number[]) => { let i = 0; return () => v[i++ % v.length] }
const full = () => join(join(emptyRoom(), 'a'.repeat(16), 'Ali', seq(0.9, 0.1)).room, 'b'.repeat(16), 'Veli', seq(0.9, 0.1)).room

const finishTurn = (room: RoomData, seat: 'white' | 'black') => {
  let next = room
  if (next.game!.dice.length === 0) next = act(next, seat, { type: 'roll' }, () => 0.4)
  while (next.game!.currentPlayer === seat && !next.game!.winner) {
    const moves = getLegalNextMoves(next.game!)
    next = act(next, seat, moves.length ? { type: 'move', move: moves[0] } : { type: 'pass' }, () => 0.3)
  }
  return next
}

describe('son hamle izi', () => {
  it('biten turun hamleleri rakibe gösterilir', () => {
    const before = full()
    const after = finishTurn(before, 'white')
    expect(after.game?.currentPlayer).toBe('black')
    expect(after.lastTurn?.by).toBe('white')
    expect(after.lastTurn?.moves).toHaveLength(2)
    expect(after.turnLog).toEqual([])
    const view = viewFor(after, 'black', { white: true, black: true })
    expect(view.lastTurn?.moves).toEqual(after.lastTurn?.moves)
  })

  it('kabul edilen geri almada turun kaydı silinir', () => {
    let room = finishTurn(full(), 'white')
    room = act(room, 'black', { type: 'roll' }, () => 0.4)
    room = act(room, 'black', { type: 'move', move: getLegalNextMoves(room.game!)[0] }, () => 0.3)
    expect(room.turnLog).toHaveLength(1)
    room = act(room, 'black', { type: 'undo' }, Math.random)
    room = act(room, 'white', { type: 'undo-answer', accept: true }, Math.random)
    expect(room.turnLog).toEqual([])
    expect(room.lastTurn?.by).toBe('white')
  })

  it('eski kayıtlı masalar yeni alanlarla açılır', () => {
    const old = { ...full() } as Partial<RoomData>
    delete old.turnLog
    delete old.lastTurn
    const normal = normalizeRoom(old as RoomData)
    expect(normal.turnLog).toEqual([])
    expect(normal.lastTurn).toBeNull()
  })

  it('oyuncunun herkese açık kimliği geri dönüşte korunur, anahtarı görünmez', () => {
    let room = full()
    room = { ...room, seats: { ...room.seats, white: { ...room.seats.white!, id: 'abcdefghjk' } } }
    room = join(room, 'a'.repeat(16), 'Ali', Math.random).room
    expect(room.seats.white?.id).toBe('abcdefghjk')
    const view = viewFor(room, 'black', { white: true, black: true })
    expect(view.ids.white).toBe('abcdefghjk')
    expect(JSON.stringify(view)).not.toContain('a'.repeat(16))
  })
})

describe('pes etme', () => {
  it('küp ortadayken pes eden 1 puan, kabul edilmiş ×2 küpte 2 puan verir; kayıt da aynı puanı yazar', () => {
    expect(act(full(), 'black', { type: 'resign' }, Math.random).score.white).toBe(1)
    let room = finishTurn(full(), 'white')
    room = act(room, 'black', { type: 'double' }, Math.random)
    room = act(room, 'white', { type: 'take' }, Math.random)
    expect(room.cube).toEqual({ value: 2, owner: 'white' })
    const before = room
    const over = act(room, 'white', { type: 'resign' }, Math.random)
    expect(over.score.black).toBe(2)
    expect(resultBetween(before, over)?.points).toBe(2)
  })
})

describe('sonuç türü', () => {
  it('pes ve katlama reddi ayrı işaretlenir', () => {
    expect(outcomeKind(full())).toBeNull()
    expect(outcomeKind(act(full(), 'black', { type: 'resign' }, Math.random))).toBe('resign')
  })
  it('oynanarak biten el tek, mars ya da katmerli mars olur', () => {
    for (let g = 0; g < 5; g += 1) {
      let room = full()
      for (let step = 0; step < 3000 && !room.game!.winner; step += 1) {
        const game = room.game!
        const moves = getLegalNextMoves(game)
        room = act(room, game.currentPlayer, game.dice.length === 0 ? { type: 'roll' }
          : moves.length ? { type: 'move', move: moves[Math.floor(Math.random() * moves.length)] } : { type: 'pass' }, Math.random)
      }
      expect(['single', 'gammon', 'backgammon']).toContain(outcomeKind(room))
    }
  })
})
