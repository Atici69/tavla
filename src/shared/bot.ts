import {
  applyMoveUnchecked,
  getLegalTurnSequences,
  type BackgammonPlayer,
  type BackgammonState,
} from './engine'

export type BackgammonDifficulty = 'easy' | 'medium' | 'hard'

function pipCount(state: BackgammonState, player: BackgammonPlayer): number {
  const onBoard = state.points.reduce((sum, point, index) => {
    if (point.owner !== player) return sum
    const distance = player === 'white' ? 24 - index : index + 1
    return sum + distance * point.count
  }, 0)
  return onBoard + state.bar[player] * 25
}

function opponentOf(player: BackgammonPlayer): BackgammonPlayer {
  return player === 'white' ? 'black' : 'white'
}

function exposedBlotRisk(state: BackgammonState, player: BackgammonPlayer): number {
  const opponent = opponentOf(player)
  let risk = 0
  state.points.forEach((point, index) => {
    if (point.owner !== player || point.count !== 1) return
    let reachable = false
    state.points.forEach((enemyPoint, enemyIndex) => {
      if (enemyPoint.owner !== opponent || enemyPoint.count === 0) return
      const distance = opponent === 'white' ? index - enemyIndex : enemyIndex - index
      if (distance >= 1 && distance <= 6) reachable = true
    })
    if (reachable) risk += 1
  })
  return risk
}

function evaluate(state: BackgammonState, player: BackgammonPlayer, hard: boolean): number {
  const opponent = opponentOf(player)
  const madePoints = state.points.filter((point) => point.owner === player && point.count >= 2).length
  const opponentMadePoints = state.points.filter((point) => point.owner === opponent && point.count >= 2).length
  const blots = state.points.filter((point) => point.owner === player && point.count === 1).length
  const opponentBlotsHit = state.bar[opponent]
  const homeMade = state.points.filter((point, index) => {
    const home = player === 'white' ? index >= 18 : index <= 5
    return home && point.owner === player && point.count >= 2
  }).length

  let score =
    state.borneOff[player] * 120 -
    pipCount(state, player) * 1.8 +
    madePoints * 8 -
    opponentMadePoints * 2 +
    opponentBlotsHit * 16 -
    state.bar[player] * 24 +
    blots * (hard ? -8 : -3) +
    homeMade * 3

  if (hard) score -= exposedBlotRisk(state, player) * 10
  if (state.winner === player) score += 100000
  if (state.winner === opponent) score -= 100000
  return score
}

/** Selects only from complete, rule-validated legal turn sequences. */
export function chooseBackgammonTurn(
  state: BackgammonState,
  difficulty: BackgammonDifficulty = 'medium',
  random: () => number = Math.random,
): ReturnType<typeof getLegalTurnSequences>[number] {
  const sequences = getLegalTurnSequences(state)
  if (sequences.length <= 1 || difficulty === 'easy') {
    return sequences[Math.min(sequences.length - 1, Math.floor(random() * sequences.length))]
  }

  const scored = sequences.map((sequence) => {
    let next = state
    for (const move of sequence) next = applyMoveUnchecked(next, move)
    return { sequence, score: evaluate(next, state.currentPlayer, difficulty === 'hard') }
  })
  const bestScore = Math.max(...scored.map((item) => item.score))
  const best = scored.filter((item) => item.score === bestScore)
  return best[Math.min(best.length - 1, Math.floor(random() * best.length))].sequence
}
