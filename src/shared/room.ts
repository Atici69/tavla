import {
  applyBackgammonMove, createBackgammonState, finishBackgammonTurn, getBackgammonResult, getLegalNextMoves,
  rollBackgammonDice, type BackgammonMove, type BackgammonPlayer, type BackgammonState,
} from './engine'

export interface Seat { token: string; name: string }
export interface RoomData {
  seats: Record<BackgammonPlayer, Seat | null>
  game: BackgammonState | null
  score: Record<BackgammonPlayer, number>
  rematch: BackgammonPlayer[]
  opening: [number, number] | null
  resigned: BackgammonPlayer | null
}
export type ClientMessage =
  | { type: 'join'; token: string; name: string; create: boolean }
  | { type: 'roll' }
  | { type: 'move'; move: BackgammonMove }
  | { type: 'pass' }
  | { type: 'resign' }
  | { type: 'rematch' }
export interface RoomView {
  you: BackgammonPlayer
  names: Record<BackgammonPlayer, string | null>
  online: Record<BackgammonPlayer, boolean>
  game: BackgammonState | null
  score: Record<BackgammonPlayer, number>
  rematch: BackgammonPlayer[]
  opening: [number, number] | null
  resigned: BackgammonPlayer | null
}
export type ServerMessage = { type: 'state'; room: RoomView } | { type: 'error'; message: string; fatal?: boolean }

export const opponentOf = (p: BackgammonPlayer): BackgammonPlayer => (p === 'white' ? 'black' : 'white')

export function emptyRoom(): RoomData {
  return { seats: { white: null, black: null }, game: null, score: { white: 0, black: 0 }, rematch: [], opening: null, resigned: null }
}

/** Standard opening: each side throws one die, the higher starts and plays both. */
export function newGame(random: () => number): { game: BackgammonState; opening: [number, number] } {
  let white = 0
  let black = 0
  do {
    white = Math.floor(random() * 6) + 1
    black = Math.floor(random() * 6) + 1
  } while (white === black)
  const game = createBackgammonState(white > black ? 'white' : 'black')
  return { game: { ...game, dice: [white, black] }, opening: [white, black] }
}

export function join(room: RoomData, token: string, name: string, random: () => number): { room: RoomData; seat: BackgammonPlayer } {
  const clean = name.trim().slice(0, 20) || 'Oyuncu'
  const existing = (['white', 'black'] as const).find((s) => room.seats[s]?.token === token)
  const seat = existing ?? (!room.seats.white ? 'white' : !room.seats.black ? 'black' : null)
  if (!seat) throw new Error('Bu masa dolu.')
  let next: RoomData = { ...room, seats: { ...room.seats, [seat]: { token, name: clean } } }
  if (!next.game && next.seats.white && next.seats.black) next = { ...next, ...newGame(random) }
  return { room: next, seat }
}

function settle(room: RoomData, game: BackgammonState): RoomData {
  const result = getBackgammonResult(game)
  if (!result || room.game?.winner) return { ...room, game }
  return { ...room, game, score: { ...room.score, [result.winner]: room.score[result.winner] + result.points } }
}

export function act(room: RoomData, seat: BackgammonPlayer, message: ClientMessage, random: () => number): RoomData {
  const game = room.game
  if (!game) throw new Error('Rakip henüz katılmadı.')
  if (message.type === 'rematch') {
    if (!game.winner) throw new Error('Oyun henüz bitmedi.')
    const votes = [...new Set([...room.rematch, seat])]
    if (votes.length < 2) return { ...room, rematch: votes }
    return { ...room, ...newGame(random), rematch: [], resigned: null }
  }
  if (game.winner) throw new Error('Oyun bitti.')
  if (message.type === 'resign') {
    const winner = opponentOf(seat)
    return {
      ...room,
      resigned: seat,
      game: { ...game, winner, dice: [] },
      score: { ...room.score, [winner]: room.score[winner] + 1 },
    }
  }
  if (game.currentPlayer !== seat) throw new Error('Sıra rakipte.')
  if (message.type === 'roll') return { ...room, game: rollBackgammonDice(game, random), opening: null }
  if (message.type === 'pass') return { ...room, game: finishBackgammonTurn(game), opening: null }
  if (message.type === 'move') {
    let next = applyBackgammonMove(game, message.move)
    if (!next.winner && getLegalNextMoves(next).length === 0) next = finishBackgammonTurn(next)
    return { ...settle(room, next), opening: null }
  }
  throw new Error('Geçersiz istek.')
}

export type Stat = 'tables' | 'started' | 'finished'

/** What happened between two saved versions of a table, for the daily counters. */
export function statsBetween(before: RoomData | undefined, after: RoomData): Stat[] {
  const stats: Stat[] = []
  const was = before?.game
  const now = after.game
  if (!before) stats.push('tables')
  if (now && !now.winner && (!was || was.winner)) stats.push('started')
  if (now?.winner && was && !was.winner) stats.push('finished')
  return stats
}

export function viewFor(room: RoomData, you: BackgammonPlayer, online: Record<BackgammonPlayer, boolean>): RoomView {
  return {
    you, online,
    names: { white: room.seats.white?.name ?? null, black: room.seats.black?.name ?? null },
    game: room.game, score: room.score, rematch: room.rematch, opening: room.opening, resigned: room.resigned,
  }
}
