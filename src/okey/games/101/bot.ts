import { evaluateMeld101, tilePenalty101 } from './engine'
import type { Tile } from '../okey/types'

export type BotDifficulty101 = 'easy' | 'medium' | 'hard'

export interface BotOpening101 {
  melds: Tile[][]
  points: number
}

function effectiveFace(tile: Tile, okey: Tile): { color: Tile['color']; number: number } | null {
  if (!tile.isFakeJoker) return { color: tile.color, number: tile.number }
  return { color: okey.color, number: okey.number }
}

function combinations<T>(items: T[], count: number): T[][] {
  const result: T[][] = []
  const visit = (start: number, chosen: T[]) => {
    if (chosen.length === count) {
      result.push([...chosen])
      return
    }
    for (let index = start; index <= items.length - (count - chosen.length); index += 1) {
      chosen.push(items[index])
      visit(index + 1, chosen)
      chosen.pop()
    }
  }
  visit(0, [])
  return result
}

function isRealOkey(tile: Tile, okey: Tile): boolean {
  return !tile.isFakeJoker && tile.color === okey.color && tile.number === okey.number
}

/** Finds disjoint opening melds; real okey tiles may fill any missing face. */
export function findBotOpening101(
  hand: Tile[],
  okey: Tile,
  indicator: Tile,
  minimumPoints = 101,
  requiredTileId?: string,
): BotOpening101 | null {
  const candidates: BotOpening101[] = []
  const wildcards = hand.filter((tile) => isRealOkey(tile, okey))
  const buckets = new Map<string, Tile[]>()
  for (const tile of hand) {
    if (isRealOkey(tile, okey)) continue
    const face = effectiveFace(tile, okey)
    if (!face) continue
    const key = `${face.color}:${face.number}`
    buckets.set(key, [...(buckets.get(key) ?? []), tile])
  }

  const addCandidate = (meld: Tile[]) => {
    if (meld.length < 3 || new Set(meld.map((tile) => tile.id)).size !== meld.length) return
    const evaluation = evaluateMeld101(meld, okey, indicator)
    if (evaluation.valid) candidates.push({ melds: [meld], points: evaluation.points })
  }

  const colors: Tile['color'][] = ['red', 'blue', 'black', 'yellow']
  for (const color of colors) {
    for (let start = 1; start <= 13; start += 1) {
      const selected: Tile[] = []
      const buildRuns = (number: number) => {
        if (selected.length >= 3) addCandidate([...selected])
        if (number > 13) return
        const options = [
          ...(buckets.get(`${color}:${number}`) ?? []),
          ...wildcards,
        ].filter((tile) => !selected.some((chosen) => chosen.id === tile.id))
        for (const tile of options) {
          selected.push(tile)
          buildRuns(number + 1)
          selected.pop()
        }
      }
      buildRuns(start)
    }
  }

  for (let number = 1; number <= 13; number += 1) {
    const options = [
      ...colors.flatMap((color) => buckets.get(`${color}:${number}`) ?? []),
      ...wildcards,
    ]
    for (const size of [3, 4]) {
      for (const meld of combinations(options, size)) addCandidate(meld)
    }
  }

  const unique = new Map<string, BotOpening101>()
  for (const candidate of candidates) {
    const ids = candidate.melds[0].map((tile) => tile.id).sort().join('|')
    unique.set(ids, candidate)
  }
  const ordered = [...unique.values()].sort((a, b) => b.points - a.points)
  let best: BotOpening101 | null = null
  let visited = 0

  const search = (index: number, used: Set<string>, melds: Tile[][], points: number) => {
    visited += 1
    if (points >= minimumPoints) {
      const containsRequiredTile = !requiredTileId || melds.some((meld) => meld.some((tile) => tile.id === requiredTileId))
      if (containsRequiredTile && (!best || points > best.points)) best = { melds: melds.map((meld) => [...meld]), points }
      return
    }
    if (index >= ordered.length || visited > 60000 || (best && points >= best.points)) return
    for (let cursor = index; cursor < ordered.length; cursor += 1) {
      const meld = ordered[cursor].melds[0]
      if (meld.some((tile) => used.has(tile.id))) continue
      const nextUsed = new Set(used)
      meld.forEach((tile) => nextUsed.add(tile.id))
      search(cursor + 1, nextUsed, [...melds, meld], points + ordered[cursor].points)
      if (best && best.points === minimumPoints) return
    }
  }
  search(0, new Set(), [], 0)
  return best
}

function discardRisk101(tile: Tile, hand: Tile[], indicator: Tile, okey?: Tile, difficulty: BotDifficulty101 = 'medium'): number {
  const face = effectiveFace(tile, okey ?? indicator)
  if (!face) return Number.POSITIVE_INFINITY

  const realOkey = Boolean(okey && isRealOkey(tile, okey))
  if (realOkey) return -1000

  let connectionValue = 0
  for (const other of hand) {
    if (other.id === tile.id) continue
    const otherFace = effectiveFace(other, okey ?? indicator)
    if (!otherFace) continue

    if (face.color === otherFace.color && Math.abs(face.number - otherFace.number) <= 2) {
      connectionValue += 5
    }
    if (face.number === otherFace.number && face.color !== otherFace.color) {
      connectionValue += 4
    }
  }

  const connectionWeight = difficulty === 'hard' ? 1.8 : difficulty === 'easy' ? 0.35 : 1
  return tilePenalty101(tile, okey ?? indicator) - Math.min(connectionValue * connectionWeight, difficulty === 'hard' ? 28 : 18)
}

export function chooseBotDiscard101(
  hand: Tile[],
  indicator: Tile,
  okey?: Tile,
  difficulty: BotDifficulty101 = 'medium',
): Tile | null {
  if (hand.length === 0) return null
  const ranked = [...hand].sort(
    (a, b) => discardRisk101(b, hand, indicator, okey, difficulty) - discardRisk101(a, hand, indicator, okey, difficulty),
  )
  if (difficulty === 'easy') return ranked[Math.floor(Math.random() * Math.min(4, ranked.length))]
  return ranked[0]
}
