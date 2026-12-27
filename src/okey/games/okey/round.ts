import type { Tile } from './types'
import type { OkeyGameState } from './turns'
import { playBotTurn } from './bot'

/** Advances consecutive computer turns until the human player is next. */
export function advanceBotsUntilPlayer(
  initial: OkeyGameState,
  humanPlayerId: string,
  okey: Tile,
  maxBotTurns = 3,
  indicator?: Tile,
): OkeyGameState {
  if (!initial.playerIds.includes(humanPlayerId)) {
    throw new Error('İnsan oyuncu masada bulunamadı.')
  }
  let state = initial
  let turns = 0
  while (!state.finished && state.playerIds[state.currentPlayerIndex] !== humanPlayerId && turns < maxBotTurns) {
    const botId = state.playerIds[state.currentPlayerIndex]
    state = playBotTurn(state, botId, okey, indicator)
    turns += 1
  }
  if (!state.finished && state.playerIds[state.currentPlayerIndex] !== humanPlayerId) {
    throw new Error('Bot tur sınırına ulaşıldı; insan oyuncunun sırası gelmedi.')
  }
  return state
}
