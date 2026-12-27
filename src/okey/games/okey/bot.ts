import type { Tile } from './types'
import { canFinishHand } from './engine'
import type { OkeyGameState } from './turns'
import { discardFromHand, drawFromDiscard, drawFromWall } from './turns'

export type OkeyBotDifficulty = 'easy' | 'medium' | 'hard'

function isRealOkey(tile: Tile, okey: Tile): boolean {
  return !tile.isFakeJoker && tile.color === okey.color && tile.number === okey.number
}

function representedTile(tile: Tile, okey: Tile): Tile {
  if (!tile.isFakeJoker) return tile
  return { ...tile, color: okey.color, number: okey.number, isFakeJoker: false }
}

/** Estimates the value of retaining a tile, including the fake-joker face. */
export function tilePotential(tile: Tile, hand: Tile[], okey: Tile, _indicator?: Tile): number {
  if (isRealOkey(tile, okey)) return 100

  const face = representedTile(tile, okey)
  let score = tile.isFakeJoker ? 1 : 0
  for (const rawOther of hand) {
    if (rawOther.id === tile.id || isRealOkey(rawOther, okey)) continue
    const other = representedTile(rawOther, okey)

    if (other.color === face.color) {
      const distance = Math.abs(other.number - face.number)
      if (distance === 1) score += 5
      else if (distance === 2) score += 2
    }
    if (other.number === face.number && other.color !== face.color) score += 4
  }
  return score
}

function hardTilePotential(tile: Tile, hand: Tile[], okey: Tile, indicator?: Tile): number {
  const base = tilePotential(tile, hand, okey, indicator)
  if (isRealOkey(tile, okey)) return base
  const face = representedTile(tile, okey)
  let strategicValue = 0
  for (const other of hand) {
    if (other.id === tile.id || isRealOkey(other, okey)) continue
    const otherFace = representedTile(other, okey)
    if (otherFace.color === face.color && Math.abs(otherFace.number - face.number) === 1) {
      strategicValue += 3
    }
    if (otherFace.number === face.number && otherFace.color !== face.color) {
      strategicValue += 2
    }
  }
  return base + strategicValue
}

export function chooseBotDiscard(
  hand: Tile[],
  okey: Tile,
  indicator?: Tile,
  difficulty: OkeyBotDifficulty = 'medium',
): Tile {
  if (hand.length === 0) throw new Error('Botun elinde atılacak taş yok.')
  if (difficulty === 'easy') {
    const ranked = [...hand].sort((a, b) =>
      tilePotential(a, hand, okey, indicator) - tilePotential(b, hand, okey, indicator),
    )
    // Easy bots deliberately make less consistent choices, but still avoid
    // routinely throwing away the real okey or an obviously useful sequence.
    const candidateCount = Math.min(4, ranked.length)
    return ranked[Math.floor(Math.random() * candidateCount)]
  }
  const score = difficulty === 'hard' ? hardTilePotential : tilePotential
  return hand.reduce((worst, candidate) =>
    score(candidate, hand, okey, indicator) < score(worst, hand, okey, indicator)
      ? candidate
      : worst,
  )
}

/**
 * Plays one complete bot turn. A bot takes the visible discard only when it
 * connects to its hand; difficulty changes its discard and pickup decisions.
 */
export function playBotTurn(
  state: OkeyGameState,
  playerId: string,
  okey: Tile,
  indicator?: Tile,
  difficulty: OkeyBotDifficulty = 'medium',
): OkeyGameState {
  if (state.playerIds[state.currentPlayerIndex] !== playerId) {
    throw new Error('Sıra bu botta değil.')
  }

  let next = state
  if (!next.hasDrawn) {
    const topDiscard = next.discard[next.discard.length - 1]
    const botHand = next.hands[next.currentPlayerIndex].tiles
    const pickupThreshold = difficulty === 'easy' ? 7 : difficulty === 'hard' ? 3 : 4
    const shouldTakeDiscard = topDiscard !== undefined &&
      tilePotential(topDiscard, botHand, okey, indicator) >= pickupThreshold

    next = shouldTakeDiscard
      ? drawFromDiscard(next, playerId)
      : drawFromWall(next, playerId)
  }

  const hand = next.hands[next.currentPlayerIndex].tiles
  const winningTile = indicator === undefined
    ? undefined
    : hand.find((candidate) => canFinishHand(hand.filter((tile) => tile.id !== candidate.id), okey, indicator))
  const discarded = winningTile ?? chooseBotDiscard(hand, okey, indicator, difficulty)
  const remaining = hand.filter((tile) => tile.id !== discarded.id)
  const winning = indicator !== undefined && canFinishHand(remaining, okey, indicator)
  return discardFromHand(next, playerId, discarded.id, winning, okey)
}
