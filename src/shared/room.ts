import { cleanChat, QUICK_LINES } from '../site/chat'
import {
  applyBackgammonMove, createBackgammonState, finishBackgammonTurn, getBackgammonResult, getLegalNextMoves,
  rollBackgammonDice, type BackgammonMove, type BackgammonPlayer, type BackgammonState,
} from './engine'
import { chooseBackgammonTurn } from './bot'
import type { GameResult, MatchKind } from './profile'

/** Time a player has for one action (roll, move, double answer, undo answer). */
export const TURN_MS = 60_000
export const CUBE_MAX = 64
export const CHAT_LIMIT = 40
export const CHAT_MAX_LENGTH = 200
/** Ready-made messages shown next to the free text box. */
export const QUICK_CHAT = QUICK_LINES

export interface Seat { token: string; name: string; /** Herkese açık oyuncu kimliği (arkadaş eklemek için). */ id?: string }
/** Bir oyuncunun son turunda yaptığı hamleler (rakibe vurgulanır). */
export interface TurnRecord { by: BackgammonPlayer; moves: BackgammonMove[] }
export interface ChatMessage { id: number; seat: BackgammonPlayer; text: string; at?: number }
export interface CubeState { value: number; owner: BackgammonPlayer | 'center' }

export interface RoomData {
  seats: Record<BackgammonPlayer, Seat | null>
  game: BackgammonState | null
  score: Record<BackgammonPlayer, number>
  rematch: BackgammonPlayer[]
  opening: [number, number] | null
  resigned: BackgammonPlayer | null
  dropped: BackgammonPlayer | null
  cube: CubeState
  doubleOffered: BackgammonPlayer | null
  undoRequest: BackgammonPlayer | null
  /** State right after the last roll, before the first move of that turn. */
  turnStart: BackgammonState | null
  turnMoves: number
  undoUsed: boolean
  messages: ChatMessage[]
  nextMessageId: number
  deadline: number | null
  /** Şu anki turda yapılan hamleler. */
  turnLog: BackgammonMove[]
  lastTurn: TurnRecord | null
}

export type ClientMessage =
  | { type: 'join'; token: string; name: string; create: boolean; chips?: string }
  | { type: 'roll' }
  | { type: 'move'; move: BackgammonMove }
  | { type: 'pass' }
  | { type: 'resign' }
  | { type: 'rematch' }
  | { type: 'double' }
  | { type: 'take' }
  | { type: 'drop' }
  | { type: 'undo' }
  | { type: 'undo-answer'; accept: boolean }
  | { type: 'say'; text: string }

export interface RoomView {
  you: BackgammonPlayer
  names: Record<BackgammonPlayer, string | null>
  online: Record<BackgammonPlayer, boolean>
  game: BackgammonState | null
  score: Record<BackgammonPlayer, number>
  rematch: BackgammonPlayer[]
  opening: [number, number] | null
  resigned: BackgammonPlayer | null
  dropped: BackgammonPlayer | null
  cube: CubeState
  doubleOffered: BackgammonPlayer | null
  undoRequest: BackgammonPlayer | null
  canUndo: boolean
  messages: ChatMessage[]
  deadline: number | null
  now: number
  lastTurn: TurnRecord | null
  ids: Record<BackgammonPlayer, string | null>
}

export type ServerMessage =
  | { type: 'state'; room: RoomView; play?: import('../okey/shared/protocol').PlayInfo | null }
  | { type: 'error'; message: string; fatal?: boolean; reason?: 'replaced' }

export const opponentOf = (p: BackgammonPlayer): BackgammonPlayer => (p === 'white' ? 'black' : 'white')

export function emptyRoom(): RoomData {
  return {
    seats: { white: null, black: null },
    game: null,
    score: { white: 0, black: 0 },
    rematch: [],
    opening: null,
    resigned: null,
    dropped: null,
    cube: { value: 1, owner: 'center' },
    doubleOffered: null,
    undoRequest: null,
    turnStart: null,
    turnMoves: 0,
    undoUsed: false,
    messages: [],
    nextMessageId: 1,
    deadline: null,
    turnLog: [],
    lastTurn: null,
  }
}

/** Fills fields that old saved rooms do not have. */
export function normalizeRoom(room: RoomData): RoomData {
  return { ...emptyRoom(), ...room, cube: room.cube ?? { value: 1, owner: 'center' } }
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

function freshGame(room: RoomData, random: () => number, now: number): RoomData {
  const started = newGame(random)
  return {
    ...room,
    ...started,
    rematch: [],
    resigned: null,
    dropped: null,
    cube: { value: 1, owner: 'center' },
    doubleOffered: null,
    undoRequest: null,
    turnStart: started.game,
    turnMoves: 0,
    undoUsed: false,
    messages: [],
    deadline: now + TURN_MS,
    turnLog: [],
    lastTurn: null,
  }
}

export function join(
  room: RoomData,
  token: string,
  name: string,
  random: () => number,
  now: number = Date.now(),
): { room: RoomData; seat: BackgammonPlayer } {
  const clean = name.trim().slice(0, 20) || 'Oyuncu'
  const existing = (['white', 'black'] as const).find((s) => room.seats[s]?.token === token)
  const seat = existing ?? (!room.seats.white ? 'white' : !room.seats.black ? 'black' : null)
  if (!seat) throw new Error('Bu masa dolu.')
  let next: RoomData = { ...room, seats: { ...room.seats, [seat]: { token, name: clean, ...(room.seats[seat]?.id ? { id: room.seats[seat]!.id } : {}) } } }
  if (!next.game && next.seats.white && next.seats.black) {
    const started = newGame(random)
    next = { ...next, ...started, turnStart: started.game, deadline: now + TURN_MS }
  } else if (next.game && !next.game.winner) {
    // A player who comes back gets a fresh clock.
    next = { ...next, deadline: now + TURN_MS }
  }
  return { room: next, seat }
}

function settle(room: RoomData, game: BackgammonState, _now: number): RoomData {
  const result = getBackgammonResult(game, room.cube.value)
  const next: RoomData = {
    ...room,
    game,
    lastTurn: closeTurn(room),
    turnLog: [],
    doubleOffered: null,
    undoRequest: null,
    turnStart: null,
    turnMoves: 0,
    undoUsed: false,
    deadline: null,
  }
  if (!result || room.game?.winner) return next
  return { ...next, score: { ...room.score, [result.winner]: room.score[result.winner] + result.points } }
}

/** Biten turun kaydı; hamle yoksa (geçilen tur) boş liste olarak tutulur. */
function closeTurn(room: RoomData, by: BackgammonPlayer | undefined = room.game?.currentPlayer): TurnRecord | null {
  if (!by) return room.lastTurn
  return { by, moves: room.turnLog }
}

export function act(
  room: RoomData,
  seat: BackgammonPlayer,
  message: ClientMessage,
  random: () => number,
  now: number = Date.now(),
): RoomData {
  const game = room.game
  if (!game) throw new Error('Rakip henüz katılmadı.')

  if (message.type === 'say') {
    const text = cleanChat(message.text, CHAT_MAX_LENGTH)
    if (!text) throw new Error('Boş mesaj.')
    const last = [...room.messages].reverse().find((m) => m.seat === seat)
    if (last?.at !== undefined && now - last.at < 1000) throw new Error('Biraz yavaş yaz.')
    const messages = [...room.messages, { id: room.nextMessageId, seat, text, at: now }].slice(-CHAT_LIMIT)
    return { ...room, messages, nextMessageId: room.nextMessageId + 1 }
  }

  if (message.type === 'rematch') {
    if (!game.winner) throw new Error('Oyun henüz bitmedi.')
    const votes = [...new Set([...room.rematch, seat])]
    if (votes.length < 2) return { ...room, rematch: votes }
    return freshGame(room, random, now)
  }
  if (game.winner) throw new Error('Oyun bitti.')

  // Pes eden taraf, kabul edilmiş katlama küpünün değeri kadar puan verir.
  if (message.type === 'resign') {
    const winner = opponentOf(seat)
    return {
      ...room,
      resigned: seat,
      doubleOffered: null,
      undoRequest: null,
      turnStart: null,
      undoUsed: false,
      deadline: null,
      game: { ...game, winner, dice: [] },
      score: { ...room.score, [winner]: room.score[winner] + room.cube.value },
    }
  }

  if (message.type === 'double') {
    if (room.doubleOffered) throw new Error('Katlama yanıtı bekleniyor.')
    if (room.undoRequest) throw new Error('Geri alma isteği bekleniyor.')
    if (game.currentPlayer !== seat) throw new Error('Sıra rakipte.')
    if (game.dice.length > 0) throw new Error('Zar atmadan önce katlanır.')
    const mayDouble = room.cube.owner === seat || (room.cube.owner === 'center' && room.cube.value === 1)
    if (!mayDouble) throw new Error('Küp sende değil.')
    if (room.cube.value >= CUBE_MAX) throw new Error('Küp en yüksek değerde.')
    return { ...room, doubleOffered: seat, deadline: now + TURN_MS }
  }

  if (message.type === 'take' || message.type === 'drop') {
    if (!room.doubleOffered) throw new Error('Katlama önerisi yok.')
    if (seat === room.doubleOffered) throw new Error('Katlama önerisini rakip yanıtlar.')
    if (message.type === 'take') {
      return {
        ...room,
        cube: { value: room.cube.value * 2, owner: seat },
        doubleOffered: null,
        turnStart: null,
        turnMoves: 0,
        undoUsed: false,
        deadline: now + TURN_MS,
      }
    }
    return {
      ...room,
      doubleOffered: null,
      dropped: seat,
      undoRequest: null,
      turnStart: null,
      turnMoves: 0,
      undoUsed: false,
      deadline: null,
      game: { ...game, winner: room.doubleOffered, dice: [] },
      score: { ...room.score, [room.doubleOffered]: room.score[room.doubleOffered] + room.cube.value },
    }
  }

  if (message.type === 'undo-answer') {
    if (!room.undoRequest) throw new Error('Geri alma isteği yok.')
    // Requester cancels, or the opponent denies.
    if (seat === room.undoRequest || !message.accept) {
      return { ...room, undoRequest: null, deadline: now + TURN_MS }
    }
    if (!room.turnStart) throw new Error('Geri alınacak hamle yok.')
    return {
      ...room,
      game: room.turnStart,
      turnStart: null,
      undoRequest: null,
      turnLog: [],
      turnMoves: 0,
      undoUsed: true,
      deadline: now + TURN_MS,
    }
  }

  if (room.doubleOffered) throw new Error('Katlama yanıtı bekleniyor.')
  if (room.undoRequest) throw new Error('Geri alma isteği bekleniyor.')

  if (message.type === 'undo') {
    if (game.currentPlayer !== seat) throw new Error('Sıra rakipte.')
    if (room.undoUsed) throw new Error('Bu turda geri alma kullanıldı.')
    if (!room.turnStart || room.turnMoves === 0) throw new Error('Geri alınacak hamle yok.')
    return { ...room, undoRequest: seat, deadline: now + TURN_MS }
  }

  if (game.currentPlayer !== seat) throw new Error('Sıra rakipte.')

  if (message.type === 'roll') {
    const rolled = rollBackgammonDice(game, random)
    return {
      ...room,
      game: rolled,
      opening: null,
      turnLog: [],
      turnStart: rolled,
      turnMoves: 0,
      undoUsed: false,
      deadline: now + TURN_MS,
    }
  }
  if (message.type === 'pass') {
    return {
      ...room,
      game: finishBackgammonTurn(game),
      opening: null,
      lastTurn: closeTurn(room, seat),
      turnLog: [],
      turnStart: null,
      turnMoves: 0,
      undoUsed: false,
      deadline: now + TURN_MS,
    }
  }
  if (message.type === 'move') {
    const next = applyBackgammonMove(game, message.move)
    const base: RoomData = { ...room, opening: null, turnMoves: room.turnMoves + 1, undoRequest: null, turnLog: [...room.turnLog, message.move] }
    if (next.winner) return settle({ ...base, turnStart: null, turnMoves: 0 }, next, now)
    if (getLegalNextMoves(next).length === 0) {
      return {
        ...base,
        game: finishBackgammonTurn(next),
        lastTurn: closeTurn(base, seat),
        turnLog: [],
        turnStart: null,
        turnMoves: 0,
        undoUsed: false,
        deadline: now + TURN_MS,
      }
    }
    return { ...base, game: next, deadline: now + TURN_MS }
  }
  throw new Error('Geçersiz istek.')
}

function playAutoTurn(
  room: RoomData,
  seat: BackgammonPlayer,
  random: () => number,
  now: number,
): RoomData {
  let next = room
  if (next.game!.winner || next.game!.currentPlayer !== seat) return next
  const sequence = chooseBackgammonTurn(next.game!, 'medium', random)
  if (!sequence || sequence.length === 0) return act(next, seat, { type: 'pass' }, random, now)
  for (const move of sequence) {
    if (next.game!.winner) break
    next = act(next, seat, { type: 'move', move }, random, now)
  }
  return next
}

/** Runs when a player does not act in time: the turn is played by the computer (or the double is dropped). */
export function timeoutAct(room: RoomData, random: () => number, now: number = Date.now()): RoomData {
  const game = room.game
  if (!game || game.winner) return { ...room, deadline: null }
  if (room.doubleOffered) return act(room, opponentOf(room.doubleOffered), { type: 'drop' }, random, now)
  const clean: RoomData = room.undoRequest ? { ...room, undoRequest: null } : room
  const seat = clean.game!.currentPlayer
  if (clean.game!.dice.length === 0) {
    return playAutoTurn(act(clean, seat, { type: 'roll' }, random, now), seat, random, now)
  }
  return playAutoTurn(clean, seat, random, now)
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

/** The finished game between two saved versions, if a game just ended. */
export function resultBetween(before: RoomData | undefined, after: RoomData): GameResult | null {
  const winner = after.game?.winner
  if (!winner || before?.game?.winner) return null
  const winnerSeat = after.seats[winner]
  const loserSeat = after.seats[opponentOf(winner)]
  if (!winnerSeat || !loserSeat) return null
  return {
    winner: { token: winnerSeat.token, name: winnerSeat.name },
    loser: { token: loserSeat.token, name: loserSeat.name },
    points: after.score[winner] - (before?.score[winner] ?? 0),
  }
}

export function viewFor(
  room: RoomData,
  you: BackgammonPlayer,
  online: Record<BackgammonPlayer, boolean>,
  now: number = Date.now(),
): RoomView {
  const game = room.game
  return {
    you,
    online,
    names: { white: room.seats.white?.name ?? null, black: room.seats.black?.name ?? null },
    game,
    score: room.score,
    rematch: room.rematch,
    opening: room.opening,
    resigned: room.resigned,
    dropped: room.dropped,
    cube: room.cube,
    doubleOffered: room.doubleOffered,
    undoRequest: room.undoRequest,
    canUndo:
      !!game && !game.winner && game.currentPlayer === you && !room.doubleOffered && !room.undoRequest &&
      room.turnStart !== null && room.turnMoves > 0 && !room.undoUsed,
    messages: room.messages,
    deadline: room.deadline,
    now,
    lastTurn: room.lastTurn,
    ids: { white: room.seats.white?.id ?? null, black: room.seats.black?.id ?? null },
  }
}

/** Biten elin türü: pes, katlama reddi, tek oyun, mars ya da katmerli mars. */
export function outcomeKind(room: RoomData): MatchKind | null {
  const game = room.game
  if (!game?.winner) return null
  if (room.resigned) return 'resign'
  if (room.dropped) return 'drop'
  return getBackgammonResult(game)?.type ?? 'single'
}
