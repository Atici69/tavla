import { describe, expect, it } from 'vitest'
import { act, emptyRoom, join, resultBetween, statsBetween, timeoutAct, TURN_MS, type RoomData } from './room'
import { getLegalNextMoves } from './engine'

const seq = (...v: number[]) => { let i = 0; return () => v[i++ % v.length] }
const full = () => join(join(emptyRoom(), 'a'.repeat(16), 'Ali', seq(0.9, 0.1)).room, 'b'.repeat(16), 'Veli', seq(0.9, 0.1)).room

const playTurn = (room: RoomData, seat: 'white' | 'black') => {
  let next = room
  if (next.game!.dice.length === 0) next = act(next, seat, { type: 'roll' }, () => 0.4)
  for (let i = 0; i < 8; i += 1) {
    if (next.game!.currentPlayer !== seat || next.game!.winner) break
    const moves = getLegalNextMoves(next.game!)
    next = act(next, seat, moves.length ? { type: 'move', move: moves[0] } : { type: 'pass' }, () => 0.3)
  }
  return next
}

/** Beyaz açılış zarını oynamış, sıra siyahta, zar yok, küp ortada. */
const fresh = () => playTurn(full(), 'white')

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
  it('biten maçın sonucu iki oyuncunun anahtarıyla bildirilir', () => {
    const playing = full()
    const over = act(playing, 'black', { type: 'resign' }, Math.random)
    expect(resultBetween(playing, over)).toEqual({
      winner: { token: 'a'.repeat(16), name: 'Ali' },
      loser: { token: 'b'.repeat(16), name: 'Veli' },
      points: 1,
    })
    expect(resultBetween(over, over)).toBeNull()
  })
})

describe('süre sınırı', () => {
  it('oyun başlayınca 60 saniyelik süre yazılır, zar atışı süreyi yeniler', () => {
    const started = join(join(emptyRoom(), 'a'.repeat(16), 'Ali', seq(0.9, 0.1), 1000).room, 'b'.repeat(16), 'Veli', seq(0.9, 0.1), 5000).room
    expect(started.deadline).toBe(5000 + TURN_MS)
    const rolled = act(fresh(), 'black', { type: 'roll' }, () => 0.2, 9000)
    expect(rolled.deadline).toBe(9000 + TURN_MS)
  })
  it('süre dolunca bilgisayar sırayı oynar ve sıra rakibe geçer', () => {
    const room = full()
    const auto = timeoutAct(room, () => 0.2, 0)
    expect(auto.game?.currentPlayer).toBe('black')
    expect(auto.game?.dice).toEqual([])
    expect(auto.deadline).not.toBeNull()
  })
  it('süre dolunca yanıtlanmayan katlama reddedilmiş sayılır', () => {
    const room = act(fresh(), 'black', { type: 'double' }, Math.random)
    const auto = timeoutAct(room, Math.random)
    expect(auto.game?.winner).toBe('black')
    expect(auto.dropped).toBe('white')
    expect(auto.score.black).toBe(1)
  })
})

describe('katlama küpü', () => {
  it('oyuncu zar atmadan önce katlar, rakip kabul edince küp ikiye çıkar ve onda kalır', () => {
    let room = act(fresh(), 'black', { type: 'double' }, Math.random)
    expect(room.doubleOffered).toBe('black')
    expect(room.cube).toEqual({ value: 1, owner: 'center' })
    expect(() => act(room, 'black', { type: 'roll' }, Math.random)).toThrow('Katlama')
    room = act(room, 'white', { type: 'take' }, Math.random)
    expect(room.doubleOffered).toBeNull()
    expect(room.cube).toEqual({ value: 2, owner: 'white' })
    expect(room.game?.currentPlayer).toBe('black')
    expect(() => act(room, 'black', { type: 'roll' }, Math.random)).not.toThrow()
  })
  it('küp sende değilse katlayamazsın, zar attıktan sonra da katlanmaz', () => {
    let room = act(fresh(), 'black', { type: 'double' }, Math.random)
    room = act(room, 'white', { type: 'take' }, Math.random)
    expect(() => act(room, 'black', { type: 'double' }, Math.random)).toThrow('Küp sende değil')
    room = act(room, 'black', { type: 'roll' }, () => 0.4)
    expect(() => act(room, 'black', { type: 'double' }, Math.random)).toThrow('Zar atmadan')
  })
  it('katlama reddedilince katlayan küpün değeri kadar puan alır', () => {
    let room = act(fresh(), 'black', { type: 'double' }, Math.random)
    room = act(room, 'white', { type: 'take' }, Math.random)
    room = playTurn(room, 'black')
    expect(room.game?.currentPlayer).toBe('white')
    room = act(room, 'white', { type: 'double' }, Math.random)
    expect(room.cube.value).toBe(2)
    expect(room.doubleOffered).toBe('white')
    room = act(room, 'black', { type: 'drop' }, Math.random)
    expect(room.game?.winner).toBe('white')
    expect(room.dropped).toBe('black')
    expect(room.score.white).toBe(2)
    expect(room.cube.value).toBe(2)
  })
  it('kabul edilen küp oyun sonu puanını çarpar', () => {
    let room = act(fresh(), 'black', { type: 'double' }, Math.random)
    room = act(room, 'white', { type: 'take' }, Math.random)
    const before = room
    for (let step = 0; step < 3000 && !room.game!.winner; step += 1) {
      const game = room.game!
      const seat = game.currentPlayer
      const moves = getLegalNextMoves(game)
      room = act(room, seat, game.dice.length === 0 ? { type: 'roll' }
        : moves.length ? { type: 'move', move: moves[Math.floor(Math.random() * moves.length)] } : { type: 'pass' }, Math.random)
    }
    const winner = room.game!.winner!
    expect(winner).not.toBeNull()
    expect(room.score[winner]).toBeGreaterThanOrEqual(2)
    expect(room.score[winner] % 2).toBe(0)
    const result = resultBetween(before, room)
    expect(result?.points).toBe(room.score[winner])
  })
  it('rövanşta küp yeniden ortada 1 olur', () => {
    let room = act(fresh(), 'black', { type: 'double' }, Math.random)
    room = act(room, 'white', { type: 'drop' }, Math.random)
    room = act(room, 'black', { type: 'rematch' }, Math.random)
    room = act(room, 'white', { type: 'rematch' }, seq(0.9, 0.1))
    expect(room.cube).toEqual({ value: 1, owner: 'center' })
    expect(room.dropped).toBeNull()
    expect(room.game?.winner).toBeNull()
  })
})

describe('hamle geri alma', () => {
  it('rakip reddedince oyun zar sonrası durumda kalır, istek kapanır', () => {
    let room = act(fresh(), 'black', { type: 'roll' }, () => 0.4)
    const rolled = room.game!
    const move = getLegalNextMoves(rolled)[0]
    const after = act(room, 'black', { type: 'move', move }, Math.random)
    room = act(after, 'black', { type: 'undo' }, Math.random)
    expect(room.undoRequest).toBe('black')
    expect(() => act(room, 'black', { type: 'move', move: getLegalNextMoves(room.game!)[0] }, Math.random)).toThrow('Geri alma')
    room = act(room, 'white', { type: 'undo-answer', accept: false }, Math.random)
    expect(room.undoRequest).toBeNull()
    expect(room.game).toEqual(after.game)
  })
  it('rakip kabul edince zar sonrası duruma dönülür, ikinci istek reddedilir', () => {
    let room = act(fresh(), 'black', { type: 'roll' }, () => 0.4)
    const rolled = room.game!
    const move = getLegalNextMoves(rolled)[0]
    room = act(room, 'black', { type: 'move', move }, Math.random)
    room = act(room, 'black', { type: 'undo' }, Math.random)
    room = act(room, 'white', { type: 'undo-answer', accept: true }, Math.random)
    expect(room.game).toEqual(rolled)
    expect(room.undoUsed).toBe(true)
    room = act(room, 'black', { type: 'move', move }, Math.random)
    expect(() => act(room, 'black', { type: 'undo' }, Math.random)).toThrow('Bu turda')
  })
  it('hamle yapmadan geri alma istenmez', () => {
    const room = act(fresh(), 'black', { type: 'roll' }, () => 0.4)
    expect(() => act(room, 'black', { type: 'undo' }, Math.random)).toThrow('Geri alınacak')
  })
  it('istek sahibi isteği iptal edebilir', () => {
    let room = act(fresh(), 'black', { type: 'roll' }, () => 0.4)
    room = act(room, 'black', { type: 'move', move: getLegalNextMoves(room.game!)[0] }, Math.random)
    room = act(room, 'black', { type: 'undo' }, Math.random)
    room = act(room, 'black', { type: 'undo-answer', accept: false }, Math.random)
    expect(room.undoRequest).toBeNull()
    expect(room.undoUsed).toBe(false)
  })
})

describe('hızlı mesaj', () => {
  it('serbest metin kabul edilir; boş ve art arda mesaj reddedilir', () => {
    let room = act(full(), 'white', { type: 'say', text: '👏' }, Math.random)
    expect(room.messages).toHaveLength(1)
    expect(room.messages[0]).toMatchObject({ seat: 'white', text: '👏' })
    expect(() => act(room, 'black', { type: 'say', text: '   ' }, Math.random)).toThrow('Boş mesaj')
    expect(() => act(room, 'white', { type: 'say', text: 'tekrar' }, Math.random)).toThrow('yavaş')
    room = act(room, 'black', { type: 'say', text: 'İyi oyun!' }, Math.random)
    expect(room.messages.map((m) => m.text)).toEqual(['👏', 'İyi oyun!'])
  })
})
