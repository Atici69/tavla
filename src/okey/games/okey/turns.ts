import type { PlayerHand, Tile } from './types'

export interface OkeyRoundResult {
  /** null: ortadaki taşlar bitti, el berabere. */
  winnerId: string | null
  finishType: 'normal' | 'okey' | 'draw'
  /** Default local scoring: 2 penalty points, doubled to 4 for an okey finish. */
  penalties: Record<string, number>
}

export interface OkeyGameState {
  playerIds: string[]
  hands: PlayerHand[]
  wall: Tile[]
  discard: Tile[]
  currentPlayerIndex: number
  hasDrawn: boolean
  finished: boolean
  winnerId: string | null
  result: OkeyRoundResult | null
}

function copyState(state: OkeyGameState): OkeyGameState {
  return {
    ...state,
    playerIds: [...state.playerIds],
    hands: state.hands.map((hand) => ({ playerId: hand.playerId, tiles: [...hand.tiles] })),
    wall: [...state.wall],
    discard: [...state.discard],
    result: state.result ? { ...state.result, penalties: { ...state.result.penalties } } : null,
  }
}

export function calculateOkeyRoundResult(
  playerIds: string[],
  winnerId: string,
  winningTile: Tile,
  okey?: Tile,
): OkeyRoundResult {
  if (!playerIds.includes(winnerId)) throw new Error('Kazanan oyuncu masada bulunmalıdır.')
  const finishType = okey && !winningTile.isFakeJoker &&
    winningTile.color === okey.color && winningTile.number === okey.number
    ? 'okey'
    : 'normal'
  const penalty = finishType === 'okey' ? 4 : 2
  return {
    winnerId,
    finishType,
    penalties: Object.fromEntries(playerIds.map((playerId) => [playerId, playerId === winnerId ? 0 : penalty])),
  }
}

function assertTurn(state: OkeyGameState, playerId: string): void {
  if (state.finished) throw new Error('Oyun sona erdi.')
  if (state.playerIds[state.currentPlayerIndex] !== playerId) throw new Error('Sıra bu oyuncuda değil.')
}

export function createGameState(
  hands: PlayerHand[],
  wall: Tile[],
  firstPlayerId: string,
): OkeyGameState {
  const playerIds = hands.map((hand) => hand.playerId)
  if (playerIds.length !== 4 || new Set(playerIds).size !== 4) {
    throw new Error('Oyun tam olarak dört farklı oyuncuyla başlamalıdır.')
  }
  const currentPlayerIndex = playerIds.indexOf(firstPlayerId)
  if (currentPlayerIndex < 0) throw new Error('İlk oyuncu oyun masasında bulunmalıdır.')
  const firstHand = hands[currentPlayerIndex]
  if (firstHand.tiles.length !== 15 || hands.some((hand, index) => index !== currentPlayerIndex && hand.tiles.length !== 14)) {
    throw new Error('Başlangıçta ilk oyuncuda 15, diğer oyuncularda 14 taş olmalıdır.')
  }
  return {
    playerIds,
    hands: hands.map((hand) => ({ playerId: hand.playerId, tiles: [...hand.tiles] })),
    wall: [...wall],
    discard: [],
    currentPlayerIndex,
    hasDrawn: true,
    finished: false,
    winnerId: null,
    result: null,
  }
}

export function drawFromWall(state: OkeyGameState, playerId: string): OkeyGameState {
  assertTurn(state, playerId)
  if (state.hasDrawn) throw new Error('Bu tur zaten taş çekildi.')
  if (state.wall.length === 0) throw new Error('Ortadaki taşlar bitti.')
  const next = copyState(state)
  next.hands[next.currentPlayerIndex].tiles.push(next.wall.shift()!)
  next.hasDrawn = true
  return next
}

export function drawFromDiscard(state: OkeyGameState, playerId: string): OkeyGameState {
  assertTurn(state, playerId)
  if (state.hasDrawn) throw new Error('Bu tur zaten taş çekildi.')
  if (state.discard.length === 0) throw new Error('Alınabilecek atılmış taş yok.')
  const next = copyState(state)
  next.hands[next.currentPlayerIndex].tiles.push(next.discard.pop()!)
  next.hasDrawn = true
  return next
}

export function discardFromHand(
  state: OkeyGameState,
  playerId: string,
  tileId: string,
  winning = false,
  okey?: Tile,
): OkeyGameState {
  assertTurn(state, playerId)
  if (!state.hasDrawn) throw new Error('Taş atmadan önce taş çekilmelidir.')
  const next = copyState(state)
  const hand = next.hands[next.currentPlayerIndex]
  const tileIndex = hand.tiles.findIndex((tile) => tile.id === tileId)
  if (tileIndex < 0) throw new Error('Atılacak taş oyuncunun elinde bulunamadı.')
  const [discarded] = hand.tiles.splice(tileIndex, 1)
  next.discard.push(discarded)
  if (winning) {
    next.finished = true
    next.winnerId = playerId
    next.result = calculateOkeyRoundResult(next.playerIds, playerId, discarded, okey)
    return next
  }
  if (next.wall.length === 0) {
    next.finished = true
    next.result = { winnerId: null, finishType: 'draw', penalties: Object.fromEntries(next.playerIds.map((id) => [id, 0])) }
    return next
  }
  next.currentPlayerIndex = (next.currentPlayerIndex + 1) % next.playerIds.length
  next.hasDrawn = false
  return next
}
