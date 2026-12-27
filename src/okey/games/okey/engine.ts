import type { OkeyRound, PlayerHand, Tile, TileColor } from './types'

const COLORS: TileColor[] = ['red', 'blue', 'black', 'yellow']

function randomIndex(max: number, random: () => number): number {
  return Math.floor(random() * max)
}

export function createTileSet(): Tile[] {
  const tiles: Tile[] = []
  for (const color of COLORS) {
    for (let number = 1; number <= 13; number += 1) {
      for (let copy = 0; copy < 2; copy += 1) {
        tiles.push({
          id: `${color}-${number}-${copy + 1}`,
          color,
          number,
          isFakeJoker: false,
        })
      }
    }
  }

  tiles.push(
    { id: 'fake-joker-1', color: 'yellow', number: 0, isFakeJoker: true },
    { id: 'fake-joker-2', color: 'yellow', number: 0, isFakeJoker: true },
  )
  return tiles
}

export function shuffleTiles(tiles: Tile[], random: () => number = Math.random): Tile[] {
  const shuffled = [...tiles]
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = randomIndex(index + 1, random)
    ;[shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]]
  }
  return shuffled
}

export function getNextTile(tile: Tile): Tile {
  if (tile.isFakeJoker) {
    throw new Error('Sahte okey gösterge taşı olamaz.')
  }
  return {
    id: `okey-from-${tile.id}`,
    color: tile.color,
    number: tile.number === 13 ? 1 : tile.number + 1,
    isFakeJoker: false,
  }
}

export function createRound(random: () => number = Math.random): OkeyRound {
  const tiles = shuffleTiles(createTileSet(), random)
  const indicator = tiles.find((tile) => !tile.isFakeJoker)!
  const okey = getNextTile(indicator)
  return { tiles: tiles.filter((tile) => tile.id !== indicator.id), indicator, okey }
}

export function dealHands(round: OkeyRound, playerIds: string[], firstPlayerId: string): PlayerHand[] {
  if (playerIds.length !== 4) {
    throw new Error('Klasik Okey dağıtımı için tam olarak 4 oyuncu gerekir.')
  }
  if (!playerIds.includes(firstPlayerId)) {
    throw new Error('İlk başlayacak oyuncu masada bulunmalıdır.')
  }

  const hands = new Map(playerIds.map((playerId) => [playerId, [] as Tile[]]))
  let cursor = 0

  for (const playerId of playerIds) {
    const count = playerId === firstPlayerId ? 15 : 14
    hands.get(playerId)!.push(...round.tiles.slice(cursor, cursor + count))
    cursor += count
  }

  return playerIds.map((playerId) => ({
    playerId,
    tiles: hands.get(playerId)!,
  }))
}

export function sortHand(tiles: Tile[]): Tile[] {
  const colorOrder: Record<TileColor, number> = { red: 0, blue: 1, black: 2, yellow: 3 }
  return [...tiles].sort((a, b) => {
    if (a.isFakeJoker !== b.isFakeJoker) return a.isFakeJoker ? 1 : -1
    return colorOrder[a.color] - colorOrder[b.color] || a.number - b.number || a.id.localeCompare(b.id)
  })
}

export function isSameColorRun(tiles: Tile[]): boolean {
  if (tiles.length < 3 || tiles.length > 13 || tiles.some((tile) => tile.isFakeJoker)) return false
  const [first] = tiles
  if (!tiles.every((tile) => tile.color === first.color)) return false
  const numbers = tiles.map((tile) => tile.number).sort((a, b) => a - b)
  if (numbers.length === 3 && numbers[0] === 1 && numbers[1] === 12 && numbers[2] === 13) return true
  return numbers.every((number, index) => index === 0 || number === numbers[index - 1] + 1)
}

export function isSameNumberGroup(tiles: Tile[]): boolean {
  if (tiles.length < 3 || tiles.length > 4 || tiles.some((tile) => tile.isFakeJoker)) return false
  const number = tiles[0].number
  return tiles.every((tile) => tile.number === number) &&
    new Set(tiles.map((tile) => tile.color)).size === tiles.length
}

export interface DealtRound {
  hands: PlayerHand[]
  wall: Tile[]
}

export function dealRound(round: OkeyRound, playerIds: string[], firstPlayerId: string): DealtRound {
  const hands = dealHands(round, playerIds, firstPlayerId)
  const dealtIds = new Set(hands.flatMap((hand) => hand.tiles.map((tile) => tile.id)))
  return {
    hands,
    wall: round.tiles.filter((tile) => !dealtIds.has(tile.id)),
  }
}


function isOkeyTile(tile: Tile, okey: Tile): boolean {
  return !tile.isFakeJoker && tile.color === okey.color && tile.number === okey.number
}

function isValidRunWithWildcards(tiles: Tile[], wildCount: number): boolean {
  if (tiles.length + wildCount < 3 || tiles.length + wildCount > 13) return false
  if (tiles.length === 0) return false
  const color = tiles[0].color
  if (tiles.some((tile) => tile.color !== color)) return false
  const numbers = tiles.map((tile) => tile.number).sort((a, b) => a - b)
  if (new Set(numbers).size !== numbers.length) return false
  if (wildCount === 0 && numbers.length === 3 && numbers[0] === 1 && numbers[1] === 12 && numbers[2] === 13) return true

  const gaps = numbers.reduce((total, number, index) => {
    if (index === 0) return total
    return total + number - numbers[index - 1] - 1
  }, 0)
  if (gaps > wildCount) return false

  const remainingWilds = wildCount - gaps
  const canExtendLeft = numbers[0] - 1
  const canExtendRight = 13 - numbers[numbers.length - 1]
  return remainingWilds <= canExtendLeft + canExtendRight
}

function isValidMeld(tiles: Tile[], okey: Tile, _indicator: Tile): boolean {
  const wildcards = tiles.filter((tile) => isOkeyTile(tile, okey))
  const naturals = tiles.filter((tile) => !isOkeyTile(tile, okey)).map((tile) =>
    tile.isFakeJoker ? { ...tile, color: okey.color, number: okey.number, isFakeJoker: false } : tile,
  )
  const wildCount = wildcards.length
  const total = tiles.length
  if (total < 3) return false

  const sameNumber = naturals.length > 0 &&
    naturals.every((tile) => tile.number === naturals[0].number) &&
    new Set(naturals.map((tile) => tile.color)).size === naturals.length &&
    total <= 4
  if (sameNumber && total <= 4) return true

  if (naturals.length === 0) return false
  return isValidRunWithWildcards(naturals, wildCount)
}

/**
 * Checks whether all 14 tiles can be partitioned into valid runs/groups.
 * Real okey tiles are wildcards; fake jokers represent the okey tile.
 */
export function canFinishHand(tiles: Tile[], okey: Tile, indicator: Tile): boolean {
  if (tiles.length !== 14) return false
  const pairs = new Map<string, Tile[]>()
  let realOkeyCount = 0
  for (const tile of tiles) {
    if (isOkeyTile(tile, okey)) {
      realOkeyCount += 1
      continue
    }
    const faceColor = tile.isFakeJoker ? okey.color : tile.color
    const faceNumber = tile.isFakeJoker ? okey.number : tile.number
    const key = `${faceColor}:${faceNumber}`
    pairs.set(key, [...(pairs.get(key) ?? []), tile])
  }
  const pairGroups = [...pairs.values()]
  const naturalPairCount = pairGroups.reduce((total, group) => total + Math.floor(group.length / 2), 0)
  const unmatchedNaturalCount = pairGroups.reduce((total, group) => total + (group.length % 2), 0)
  const remainingOkeys = realOkeyCount - unmatchedNaturalCount
  if (remainingOkeys >= 0 && remainingOkeys % 2 === 0 &&
    naturalPairCount + unmatchedNaturalCount + remainingOkeys / 2 === 7) return true
  // Hızlı eleme: hiçbir taşla bağlanamayan bir taş ancak iki gerçek okeyle per olabilir.
  const faces = tiles.filter((tile) => !isOkeyTile(tile, okey)).map((tile) => (tile.isFakeJoker ? okey : tile))
  const isolated = faces.filter((a, i) => !faces.some((b, j) => i !== j && (
    a.color === b.color
      ? a.number !== b.number && (Math.abs(a.number - b.number) <= 1 + realOkeyCount || (a.number === 1 && b.number >= 12) || (b.number === 1 && a.number >= 12))
      : a.number === b.number
  ))).length
  if (isolated * 2 > realOkeyCount) return false
  const meldMasks: number[] = []
  const limit = 1 << tiles.length

  for (let mask = 1; mask < limit; mask += 1) {
    const count = bitCount(mask)
    if (count < 3 || count > 13) continue
    const meld = tiles.filter((_, index) => (mask & (1 << index)) !== 0)
    if (isValidMeld(meld, okey, indicator)) meldMasks.push(mask)
  }

  const byFirstTile = Array.from({ length: tiles.length }, () => [] as number[])
  for (const mask of meldMasks) {
    for (let index = 0; index < tiles.length; index += 1) {
      if ((mask & (1 << index)) !== 0) {
        byFirstTile[index].push(mask)
        break
      }
    }
  }

  const memo = new Map<number, boolean>()
  const solve = (remaining: number): boolean => {
    if (remaining === 0) return true
    const cached = memo.get(remaining)
    if (cached !== undefined) return cached
    let first = 0
    while ((remaining & (1 << first)) === 0) first += 1
    for (const meldMask of byFirstTile[first]) {
      if ((meldMask & remaining) === meldMask && solve(remaining ^ meldMask)) {
        memo.set(remaining, true)
        return true
      }
    }
    memo.set(remaining, false)
    return false
  }

  return solve(limit - 1)
}

function bitCount(value: number): number {
  let count = 0
  let remaining = value
  while (remaining !== 0) {
    remaining &= remaining - 1
    count += 1
  }
  return count
}
