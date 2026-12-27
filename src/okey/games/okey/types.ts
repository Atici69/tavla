export type TileColor = 'red' | 'blue' | 'black' | 'yellow'

export interface Tile {
  id: string
  color: TileColor
  number: number
  isFakeJoker: boolean
}

export interface OkeyRound {
  tiles: Tile[]
  okey: Tile
  indicator: Tile
}

export interface PlayerHand {
  playerId: string
  tiles: Tile[]
}
