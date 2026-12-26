export type BackgammonPlayer = 'white' | 'black'

export interface BackgammonPoint {
  owner: BackgammonPlayer | null
  count: number
}

export interface BackgammonState {
  points: BackgammonPoint[]
  bar: Record<BackgammonPlayer, number>
  borneOff: Record<BackgammonPlayer, number>
  currentPlayer: BackgammonPlayer
  dice: number[]
  winner: BackgammonPlayer | null
}

export interface BackgammonMove {
  from: number | 'bar'
  to: number | 'off'
  die: number
}

const emptyPoint = (): BackgammonPoint => ({ owner: null, count: 0 })

export function createBackgammonState(firstPlayer: BackgammonPlayer = 'white'): BackgammonState {
  const points = Array.from({ length: 24 }, emptyPoint)
  const set = (index: number, owner: BackgammonPlayer, count: number) => {
    points[index] = { owner, count }
  }
  // Standard starting layout, mirrored for the two directions of travel.
  set(0, 'white', 2)
  set(11, 'white', 5)
  set(16, 'white', 3)
  set(18, 'white', 5)
  set(23, 'black', 2)
  set(12, 'black', 5)
  set(7, 'black', 3)
  set(5, 'black', 5)
  return {
    points,
    bar: { white: 0, black: 0 },
    borneOff: { white: 0, black: 0 },
    currentPlayer: firstPlayer,
    dice: [],
    winner: null,
  }
}

function direction(player: BackgammonPlayer): 1 | -1 {
  return player === 'white' ? 1 : -1
}

function isHomeBoard(player: BackgammonPlayer, point: number): boolean {
  return player === 'white' ? point >= 18 && point <= 23 : point >= 0 && point <= 5
}

function allCheckersHome(state: BackgammonState, player: BackgammonPlayer): boolean {
  if (state.bar[player] > 0) return false
  return state.points.every((point, index) => point.owner !== player || isHomeBoard(player, index))
}

function canBearOffFrom(state: BackgammonState, player: BackgammonPlayer, from: number, die: number): boolean {
  if (!allCheckersHome(state, player) || !isHomeBoard(player, from)) return false
  const destination = from + direction(player) * die
  if (player === 'white' ? destination === 24 : destination === -1) return true
  if (player === 'white' ? destination < 24 : destination > -1) return false

  // An oversized die may bear off only when no checker is farther from the exit.
  if (player === 'white') {
    return !state.points.some((point, index) => index < from && point.owner === player && point.count > 0)
  }
  return !state.points.some((point, index) => index > from && point.owner === player && point.count > 0)
}

function destinationOpen(state: BackgammonState, player: BackgammonPlayer, to: number): boolean {
  const point = state.points[to]
  return point.owner === null || point.owner === player || point.count === 1
}

export function getLegalMovesForDie(
  state: BackgammonState,
  player: BackgammonPlayer,
  die: number,
): BackgammonMove[] {
  if (die < 1 || die > 6 || state.winner) return []
  const moves: BackgammonMove[] = []
  const step = direction(player)

  if (state.bar[player] > 0) {
    const destination = player === 'white' ? die - 1 : 24 - die
    if (destinationOpen(state, player, destination)) moves.push({ from: 'bar', to: destination, die })
    return moves
  }

  state.points.forEach((point, from) => {
    if (point.owner !== player || point.count === 0) return
    const destination = from + step * die
    if (destination >= 0 && destination < 24) {
      if (destinationOpen(state, player, destination)) moves.push({ from, to: destination, die })
    } else if (canBearOffFrom(state, player, from, die)) {
      moves.push({ from, to: 'off', die })
    }
  })
  return moves
}

export function rollBackgammonDice(
  state: BackgammonState,
  random: () => number = Math.random,
): BackgammonState {
  if (state.winner) throw new Error('Oyun sona erdi.')
  if (state.dice.length > 0) throw new Error('Önce mevcut zarları kullanmalısınız.')
  const first = Math.floor(random() * 6) + 1
  const second = Math.floor(random() * 6) + 1
  return { ...state, dice: first === second ? [first, first, first, first] : [first, second] }
}

export function applyMoveUnchecked(state: BackgammonState, move: BackgammonMove): BackgammonState {
  const next: BackgammonState = {
    ...state,
    points: state.points.map((point) => ({ ...point })),
    bar: { ...state.bar },
    borneOff: { ...state.borneOff },
    dice: [...state.dice],
  }
  const player = next.currentPlayer
  const opponent: BackgammonPlayer = player === 'white' ? 'black' : 'white'

  if (move.from === 'bar') {
    next.bar[player] -= 1
  } else {
    const source = next.points[move.from]
    source.count -= 1
    if (source.count === 0) source.owner = null
  }

  if (move.to === 'off') {
    next.borneOff[player] += 1
  } else {
    const target = next.points[move.to]
    if (target.owner === opponent && target.count === 1) {
      target.owner = null
      target.count = 0
      next.bar[opponent] += 1
    }
    if (target.owner === player) target.count += 1
    else {
      target.owner = player
      target.count = 1
    }
  }

  next.dice.splice(next.dice.indexOf(move.die), 1)
  if (next.borneOff[player] === 15) next.winner = player
  return next
}

function positionKey(state: BackgammonState): string {
  const points = state.points.map((p) => (p.owner ? `${p.owner[0]}${p.count}` : '')).join(',')
  return `${points}|${state.bar.white}.${state.bar.black}|${state.borneOff.white}.${state.borneOff.black}|${state.dice.join('')}`
}

export function getLegalTurnSequences(
  state: BackgammonState,
  memo: Map<string, BackgammonMove[][]> = new Map(),
): BackgammonMove[][] {
  if (state.winner || state.dice.length === 0) return [[]]
  const key = positionKey(state)
  const cached = memo.get(key)
  if (cached) return cached
  const sequences: BackgammonMove[][] = []
  for (const die of [...new Set(state.dice)]) {
    for (const move of getLegalMovesForDie(state, state.currentPlayer, die)) {
      const next = applyMoveUnchecked(state, move)
      for (const tail of getLegalTurnSequences(next, memo)) sequences.push([move, ...tail])
    }
  }
  if (sequences.length === 0) return [[]]
  const maximumMoves = Math.max(...sequences.map((sequence) => sequence.length))
  let best = sequences.filter((sequence) => sequence.length === maximumMoves)

  // If only one of two different dice can be played, the higher die is compulsory.
  if (state.dice.length === 2 && new Set(state.dice).size === 2 && maximumMoves === 1) {
    const higherDie = Math.max(...state.dice)
    if (getLegalMovesForDie(state, state.currentPlayer, higherDie).length > 0) {
      best = best.filter((sequence) => sequence[0]?.die === higherDie)
    }
  }
  memo.set(key, best)
  return best
}

export function getLegalNextMoves(state: BackgammonState): BackgammonMove[] {
  const firstMoves = getLegalTurnSequences(state)
    .filter((sequence) => sequence.length > 0)
    .map((sequence) => sequence[0])
  const unique = new Map(firstMoves.map((move) => [`${move.from}->${move.to}:${move.die}`, move]))
  return [...unique.values()]
}

export function applyBackgammonMove(state: BackgammonState, move: BackgammonMove): BackgammonState {
  const isAllowed = getLegalNextMoves(state).some((legal) =>
    legal.from === move.from && legal.to === move.to && legal.die === move.die,
  )
  if (!isAllowed) throw new Error('Geçersiz hamle veya zar kullanım sırası.')
  return applyMoveUnchecked(state, move)
}

export function finishBackgammonTurn(state: BackgammonState): BackgammonState {
  if (state.winner) return state
  if (getLegalNextMoves(state).length > 0) {
    throw new Error('Kullanılabilir hamle varken tur bitirilemez.')
  }
  return {
    ...state,
    currentPlayer: state.currentPlayer === 'white' ? 'black' : 'white',
    dice: [],
  }
}

export interface BackgammonResult {
  winner: BackgammonPlayer
  loser: BackgammonPlayer
  type: 'single' | 'gammon' | 'backgammon'
  multiplier: 1 | 2 | 3
  points: number
}

export function getBackgammonResult(
  state: BackgammonState,
  stake = 1,
): BackgammonResult | null {
  if (!state.winner) return null
  if (!Number.isInteger(stake) || stake < 1) throw new Error('Oyun puanı pozitif tam sayı olmalıdır.')
  const winner = state.winner
  const loser: BackgammonPlayer = winner === 'white' ? 'black' : 'white'
  if (state.borneOff[loser] > 0) {
    return { winner, loser, type: 'single', multiplier: 1, points: stake }
  }

  const winnerHomeChecker = state.points.some((point, index) =>
    point.owner === loser && point.count > 0 && isHomeBoard(winner, index),
  )
  const isBackgammon = state.bar[loser] > 0 || winnerHomeChecker
  const multiplier = isBackgammon ? 3 : 2
  return {
    winner,
    loser,
    type: isBackgammon ? 'backgammon' : 'gammon',
    multiplier,
    points: stake * multiplier,
  }
}
