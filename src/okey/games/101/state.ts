import { canOpen101, canOpenDouble101, evaluateMeld101, findPairs101, handPenalty101 } from './engine'
import { createRound, shuffleTiles } from '../okey/engine'
import { findBotOpening101 } from './bot'
import type { Tile } from '../okey/types'

export interface Player101 {
  playerId: string
  tiles: Tile[]
  opened: boolean
  tableMelds: Tile[][]
  tablePairs: Tile[][]
}

export interface RoundResult101 {
  winnerId: string | null
  reason: 'finish' | 'wall'
  /** Penalty points for this hand; lower is better. */
  scores: Record<string, number>
}

export interface GameState101 {
  playerIds: string[]
  players: Player101[]
  indicator: Tile
  okey: Tile
  wall: Tile[]
  discard: Tile[]
  currentPlayerIndex: number
  hasDrawn: boolean
  finished: boolean
  winnerId: string | null
  roundResult: RoundResult101 | null
  discardDrawnTileId: string | null
  processedMeldTilesThisTurn: number
}

function copyState(state: GameState101): GameState101 {
  return {
    ...state,
    playerIds: [...state.playerIds],
    players: state.players.map((player) => ({
      ...player,
      tiles: [...player.tiles],
      tableMelds: player.tableMelds.map((meld) => [...meld]),
      tablePairs: player.tablePairs.map((pair) => [...pair]),
    })),
    wall: [...state.wall],
    discard: [...state.discard],
    roundResult: state.roundResult ? { ...state.roundResult, scores: { ...state.roundResult.scores } } : null,
  }
}

/**
 * Default hand-end scoring: winner receives 0; players who opened receive
 * the face-value total of tiles left in hand; unopened players receive 202.
 * Keep this policy isolated so table-specific variants can be added later.
 */
export function calculateRound101Scores(
  players: Player101[],
  winnerId: string | null,
  okey: Tile,
): Record<string, number> {
  return Object.fromEntries(players.map((player) => [
    player.playerId,
    player.playerId === winnerId
      ? 0
      : player.opened
        ? handPenalty101(player.tiles, okey) * (player.tablePairs.length > 0 ? 2 : 1)
        : 202,
  ]))
}

export function createGameState101(
  playerIds: string[],
  firstPlayerId: string,
  random: () => number = Math.random,
): GameState101 {
  if (playerIds.length !== 4 || new Set(playerIds).size !== 4) {
    throw new Error('101 Okey masası dört farklı oyuncudan oluşmalıdır.')
  }
  const firstIndex = playerIds.indexOf(firstPlayerId)
  if (firstIndex < 0) throw new Error('İlk oyuncu masada bulunmalıdır.')

  const round = createRound(random)
  const shuffled = shuffleTiles(round.tiles, random)
  let cursor = 0
  const players = playerIds.map((playerId, index) => {
    const count = index === firstIndex ? 22 : 21
    const tiles = shuffled.slice(cursor, cursor + count)
    cursor += count
    return { playerId, tiles, opened: false, tableMelds: [], tablePairs: [] }
  })

  return {
    playerIds: [...playerIds],
    players,
    indicator: round.indicator,
    okey: round.okey,
    wall: shuffled.slice(cursor),
    discard: [],
    currentPlayerIndex: firstIndex,
    // The starting player receives 22 tiles and discards without drawing.
    hasDrawn: true,
    finished: false,
    winnerId: null,
    roundResult: null,
    discardDrawnTileId: null,
    processedMeldTilesThisTurn: 0,
  }
}

function assertCurrentTurn(state: GameState101, playerId: string): void {
  if (state.finished) throw new Error('Oyun sona erdi.')
  if (state.playerIds[state.currentPlayerIndex] !== playerId) throw new Error('Sıra bu oyuncuda değil.')
}

export function draw101FromWall(state: GameState101, playerId: string): GameState101 {
  assertCurrentTurn(state, playerId)
  if (state.hasDrawn) throw new Error('Bu tur zaten taş çekildi.')
  if (state.wall.length === 0) throw new Error('Ortadaki taşlar bitti.')
  const next = copyState(state)
  next.players[next.currentPlayerIndex].tiles.push(next.wall.shift()!)
  next.discardDrawnTileId = null
  next.processedMeldTilesThisTurn = 0
  next.hasDrawn = true
  return next
}

export function canUseDiscard101(state: GameState101, playerId: string, discarded = state.discard[state.discard.length - 1]): boolean {
  if (!discarded || state.playerIds[state.currentPlayerIndex] !== playerId) return false
  const player = state.players[state.currentPlayerIndex]
  if (player.opened) {
    return state.players.some((owner) =>
      owner.tableMelds.some((meld) => evaluateMeld101([...meld, discarded], state.okey, state.indicator).valid),
    )
  }
  const opening = findBotOpening101([...player.tiles, discarded], state.okey, state.indicator, 101, discarded.id)
  if (opening) return true
  const pairs = findPairs101([...player.tiles, discarded], state.okey, discarded.id)
  return Boolean(pairs && pairs.length >= 5)
}

export function draw101FromDiscard(state: GameState101, playerId: string): GameState101 {
  assertCurrentTurn(state, playerId)
  if (state.hasDrawn) throw new Error('Bu tur zaten taş çekildi.')
  if (state.discard.length === 0) throw new Error('Alınabilecek atılmış taş yok.')
  const discarded = state.discard[state.discard.length - 1]
  if (!canUseDiscard101(state, playerId, discarded)) throw new Error('Atılan taşı aynı turda açmada veya işlemede kullanmalısın.')
  const next = copyState(state)
  next.players[next.currentPlayerIndex].tiles.push(next.discard.pop()!)
  next.discardDrawnTileId = discarded.id
  next.processedMeldTilesThisTurn = 0
  next.hasDrawn = true
  return next
}

export function open101Melds(
  state: GameState101,
  playerId: string,
  melds: Tile[][],
): GameState101 {
  assertCurrentTurn(state, playerId)
  if (!state.hasDrawn) throw new Error('Per açmadan önce bu tur taş çekilmelidir.')
  const player = state.players[state.currentPlayerIndex]
  if (player.opened) throw new Error('Oyuncu bu elde zaten açılış yaptı.')
  const available = new Map(player.tiles.map((tile) => [tile.id, tile]))
  const flattened = melds.flat()
  if (flattened.some((tile) => !available.has(tile.id))) throw new Error('Açılacak taşlar oyuncunun elinde bulunmalıdır.')
  if (new Set(flattened.map((tile) => tile.id)).size !== flattened.length) {
    throw new Error('Aynı taş birden fazla per içinde kullanılamaz.')
  }
  if (flattened.length >= player.tiles.length) throw new Error('Açılıştan sonra atmak için elinde en az bir taş kalmalıdır.')
  if (!canOpen101(melds, state.okey, state.indicator)) throw new Error('Perlerin toplamı 101 puana ulaşmıyor veya geçersiz per var.')

  const next = copyState(state)
  const nextPlayer = next.players[next.currentPlayerIndex]
  const usedIds = new Set(flattened.map((tile) => tile.id))
  nextPlayer.tiles = nextPlayer.tiles.filter((tile) => !usedIds.has(tile.id))
  nextPlayer.tableMelds.push(...melds.map((meld) => [...meld]))
  nextPlayer.opened = true
  return next
}

export function open101Double(
  state: GameState101,
  playerId: string,
  pairs: Tile[][],
): GameState101 {
  assertCurrentTurn(state, playerId)
  if (!state.hasDrawn) throw new Error('Çift açmadan önce bu tur taş çekilmelidir.')
  const player = state.players[state.currentPlayerIndex]
  if (player.opened) throw new Error('Oyuncu bu elde zaten açılış yaptı.')
  const available = new Map(player.tiles.map((tile) => [tile.id, tile]))
  const flattened = pairs.flat()
  if (flattened.some((tile) => !available.has(tile.id))) throw new Error('Açılacak çiftler oyuncunun elinde bulunmalıdır.')
  if (flattened.length >= player.tiles.length) throw new Error('Çift açılışından sonra atmak için elinde en az bir taş kalmalıdır.')
  if (!canOpenDouble101(pairs, 5, state.okey)) throw new Error('Çift açılışı için en az beş geçerli çift gerekir.')

  const next = copyState(state)
  const nextPlayer = next.players[next.currentPlayerIndex]
  const usedIds = new Set(flattened.map((tile) => tile.id))
  nextPlayer.tiles = nextPlayer.tiles.filter((tile) => !usedIds.has(tile.id))
  nextPlayer.tablePairs.push(...pairs.map((pair) => [...pair]))
  nextPlayer.opened = true
  return next
}

export function lay101OnMeld(
  state: GameState101,
  playerId: string,
  tileId: string,
  targetPlayerId: string,
  meldIndex: number,
): GameState101 {
  assertCurrentTurn(state, playerId)
  if (!state.hasDrawn) throw new Error('Taş işlemek için önce bu tur taş çekilmelidir.')
  const player = state.players[state.currentPlayerIndex]
  if (!player.opened) throw new Error('Masaya taş işlemek için önce açılış yapmalısınız.')
  if (player.tablePairs.length > 0 && state.processedMeldTilesThisTurn >= 2) throw new Error('Çift açan oyuncu bir turda en fazla iki taş işleyebilir.')
  if (player.tiles.length <= 1) throw new Error('Son taşını işleyemezsin, atarak bitirmelisin.')
  const tile = player.tiles.find((candidate) => candidate.id === tileId)
  if (!tile) throw new Error('İşlenecek taş oyuncunun elinde bulunamadı.')
  const target = state.players.find((candidate) => candidate.playerId === targetPlayerId)
  const meld = target?.tableMelds[meldIndex]
  if (!target || !meld) throw new Error('İşlenecek hedef per bulunamadı.')
  if (!evaluateMeld101([...meld, tile], state.okey, state.indicator).valid) {
    throw new Error('Bu taş seçilen pere eklenemez.')
  }

  const next = copyState(state)
  const nextPlayer = next.players[next.currentPlayerIndex]
  nextPlayer.tiles = nextPlayer.tiles.filter((candidate) => candidate.id !== tileId)
  const nextTarget = next.players.find((candidate) => candidate.playerId === targetPlayerId)!
  nextTarget.tableMelds[meldIndex] = [...nextTarget.tableMelds[meldIndex], tile]
  next.processedMeldTilesThisTurn += 1
  return next
}

export function discard101FromHand(
  state: GameState101,
  playerId: string,
  tileId: string,
): GameState101 {
  assertCurrentTurn(state, playerId)
  if (!state.hasDrawn) throw new Error('Taş atmadan önce taş çekilmelidir.')
  const next = copyState(state)
  const player = next.players[next.currentPlayerIndex]
  const tileIndex = player.tiles.findIndex((tile) => tile.id === tileId)
  if (tileIndex < 0) throw new Error('Atılacak taş oyuncunun elinde bulunamadı.')
  if (state.discardDrawnTileId && player.tiles.some((tile) => tile.id === state.discardDrawnTileId)) {
    throw new Error('Atılan taşı aynı turda açmada veya işlemede kullanmalısın.')
  }
  const [discarded] = player.tiles.splice(tileIndex, 1)
  next.discard.push(discarded)
  next.discardDrawnTileId = null
  if (player.opened && player.tiles.length === 0) {
    next.finished = true
    next.winnerId = playerId
    next.roundResult = {
      winnerId: playerId,
      reason: 'finish',
      scores: calculateRound101Scores(next.players, playerId, next.okey),
    }
    return next
  }
  if (next.wall.length === 0) {
    next.finished = true
    next.roundResult = { winnerId: null, reason: 'wall', scores: calculateRound101Scores(next.players, null, next.okey) }
    return next
  }
  next.currentPlayerIndex = (next.currentPlayerIndex + 1) % next.playerIds.length
  next.hasDrawn = false
  next.processedMeldTilesThisTurn = 0
  return next
}

/** Yerden alınan ve henüz kullanılmayan taşı geri bırakır. */
export function return101Discard(state: GameState101, playerId: string): GameState101 {
  assertCurrentTurn(state, playerId)
  const next = copyState(state)
  const player = next.players[next.currentPlayerIndex]
  const index = player.tiles.findIndex((tile) => tile.id === state.discardDrawnTileId)
  if (index < 0) throw new Error('Geri bırakılacak taş yok.')
  next.discard.push(...player.tiles.splice(index, 1))
  next.discardDrawnTileId = null
  next.hasDrawn = false
  return next
}
