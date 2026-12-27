import type { Tile } from '../okey/types'

export type MeldKind101 = 'run' | 'group'

export interface MeldEvaluation101 {
  valid: boolean
  kind: MeldKind101 | null
  points: number
}

function isRealOkey(tile: Tile, okey: Tile): boolean {
  return !tile.isFakeJoker && tile.color === okey.color && tile.number === okey.number
}

function naturalTile(tile: Tile, okey: Tile): Tile {
  return tile.isFakeJoker
    ? { ...tile, color: okey.color, number: okey.number, isFakeJoker: false }
    : tile
}

function evaluateNaturalMeld(tiles: Tile[]): MeldEvaluation101 | null {
  if (tiles.length < 3 || tiles.length > 13) return null

  const sameColor = tiles.every((tile) => tile.color === tiles[0].color)
  const numbers = tiles.map((tile) => tile.number).sort((a, b) => a - b)
  const isRun = sameColor &&
    new Set(numbers).size === numbers.length &&
    numbers.every((number, index) => index === 0 || number === numbers[index - 1] + 1)

  if (isRun) {
    return { valid: true, kind: 'run', points: numbers.reduce((sum, number) => sum + number, 0) }
  }

  const sameNumber = tiles.every((tile) => tile.number === tiles[0].number)
  const uniqueColors = new Set(tiles.map((tile) => tile.color)).size === tiles.length
  if (sameNumber && uniqueColors && tiles.length <= 4) {
    return { valid: true, kind: 'group', points: tiles[0].number * tiles.length }
  }

  return null
}

/**
 * Evaluates a 101 meld. Real okey tiles are wild; fake jokers represent
 * the okey tile. The best legal assignment is used for opening points.
 */
export function evaluateMeld101(
  tiles: Tile[],
  okey: Tile,
  _indicator: Tile,
): MeldEvaluation101 {
  if (tiles.length < 3 || tiles.length > 13 || new Set(tiles.map((tile) => tile.id)).size !== tiles.length) {
    return { valid: false, kind: null, points: 0 }
  }

  const wildCount = tiles.filter((tile) => isRealOkey(tile, okey)).length
  const naturals = tiles
    .filter((tile) => !isRealOkey(tile, okey))
    .map((tile) => naturalTile(tile, okey))

  if (wildCount === 0) {
    return evaluateNaturalMeld(naturals) ?? { valid: false, kind: null, points: 0 }
  }

  let best: MeldEvaluation101 | null = null
  const assignments: Tile[] = []
  const colors: Tile['color'][] = ['red', 'blue', 'black', 'yellow']

  const search = (remaining: number) => {
    if (remaining === 0) {
      const result = evaluateNaturalMeld([...naturals, ...assignments])
      if (result && (!best || result.points > best.points)) best = result
      return
    }
    for (const color of colors) {
      for (let number = 1; number <= 13; number += 1) {
        assignments.push({
          id: `wild-assignment-${remaining}-${color}-${number}`,
          color,
          number,
          isFakeJoker: false,
        })
        search(remaining - 1)
        assignments.pop()
      }
    }
  }

  search(wildCount)
  return best ?? { valid: false, kind: null, points: 0 }
}

export function canOpen101(
  melds: Tile[][],
  okey: Tile,
  _indicator: Tile,
  minimumPoints = 101,
): boolean {
  if (melds.length === 0 || minimumPoints < 1) return false
  let total = 0
  for (const meld of melds) {
    const evaluation = evaluateMeld101(meld, okey, _indicator)
    if (!evaluation.valid) return false
    total += evaluation.points
  }
  return total >= minimumPoints
}

function isRealOkeyPairTile(tile: Tile, okey: Tile): boolean {
  return !tile.isFakeJoker && tile.color === okey.color && tile.number === okey.number
}

/** A fake joker is fixed to the okey face; a real okey is a one-tile wildcard. */
function pairFace(tile: Tile, okey: Tile): { color: Tile['color']; number: number } | null {
  if (isRealOkeyPairTile(tile, okey)) return null
  if (tile.isFakeJoker) return { color: okey.color, number: okey.number }
  return { color: tile.color, number: tile.number }
}

/** One real okey can complete a pair with any single non-wild tile. */
export function isPair101(tiles: Tile[], okey?: Tile): boolean {
  if (tiles.length !== 2 || tiles[0].id === tiles[1].id) return false
  if (!okey) return !tiles.some((tile) => tile.isFakeJoker) && tiles[0].color === tiles[1].color && tiles[0].number === tiles[1].number
  const first = pairFace(tiles[0], okey)
  const second = pairFace(tiles[1], okey)
  if (!first && !second) return false
  if (!first || !second) return true
  return first.color === second.color && first.number === second.number
}

/** Finds natural/fake-joker pairs, then uses real okeys on otherwise unpaired tiles. */
export function findPairs101(tiles: Tile[], okey: Tile, requiredTileId?: string): Tile[][] | null {
  const groups = new Map<string, Tile[]>()
  const wildcards: Tile[] = []
  for (const tile of tiles) {
    if (isRealOkeyPairTile(tile, okey)) {
      wildcards.push(tile)
      continue
    }
    const face = pairFace(tile, okey)!
    const key = `${face.color}:${face.number}`
    groups.set(key, [...(groups.get(key) ?? []), tile])
  }

  const pairs: Tile[][] = []
  if (requiredTileId) {
    const wildcardIndex = wildcards.findIndex((tile) => tile.id === requiredTileId)
    if (wildcardIndex >= 0) {
      wildcards.unshift(...wildcards.splice(wildcardIndex, 1))
    } else {
      let required: Tile | undefined
      let partner: Tile | undefined
      for (const group of groups.values()) {
        const index = group.findIndex((tile) => tile.id === requiredTileId)
        if (index < 0) continue
        required = group.splice(index, 1)[0]
        if (group.length > 0) partner = group.shift()
        else if (wildcards.length > 0) partner = wildcards.shift()
        break
      }
      if (!required || !partner) return null
      pairs.push([required, partner])
    }
  }

  for (const wildcard of wildcards) {
    const availableGroups = [...groups.values()].filter((group) => group.length > 0)
    const partnerGroup = availableGroups.find((group) => group.length % 2 === 1)
      ?? availableGroups[0]
    if (!partnerGroup) break
    const partnerIndex = partnerGroup.length % 2 === 1 ? partnerGroup.length - 1 : 0
    const [partner] = partnerGroup.splice(partnerIndex, 1)
    pairs.push([wildcard, partner])
  }

  for (const group of groups.values()) {
    for (let index = 0; index + 1 < group.length; index += 2) {
      pairs.push([group[index], group[index + 1]])
    }
  }

  if (requiredTileId && !pairs.some((pair) => pair.some((tile) => tile.id === requiredTileId))) return null
  return pairs
}

export function canOpenDouble101(pairs: Tile[][], minimumPairs = 5, okey?: Tile): boolean {
  if (minimumPairs < 1 || pairs.length < minimumPairs || !pairs.every((pair) => isPair101(pair, okey))) return false
  const tileIds = pairs.flat().map((tile) => tile.id)
  return new Set(tileIds).size === tileIds.length
}

export function tilePenalty101(tile: Tile, okey: Tile): number {
  // A real okey left in hand carries the special 101-point penalty.
  // A fake joker is not wild: it keeps the printed face of the current okey.
  if (isRealOkey(tile, okey)) return 101
  return naturalTile(tile, okey).number
}

export function handPenalty101(tiles: Tile[], okey: Tile): number {
  return tiles.reduce((total, tile) => total + tilePenalty101(tile, okey), 0)
}
