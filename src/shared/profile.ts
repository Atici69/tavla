export interface PlayerProfile {
  token: string
  name: string
  wins: number
  losses: number
  points: number
  rating: number
}

export interface GameResult {
  winner: { token: string; name: string }
  loser: { token: string; name: string }
  points: number
}

export const START_RATING = 1000
export const LEADERBOARD_SIZE = 20
const K = 28

export function expectedScore(a: number, b: number): number {
  return 1 / (1 + 10 ** ((b - a) / 400))
}

/** Elo-style change: the winner gains, the loser loses the same amount. */
export function updatedRatings(winner: number, loser: number): [number, number] {
  const delta = Math.round(K * (1 - expectedScore(winner, loser)))
  return [winner + delta, Math.max(100, loser - delta)]
}

export function blankProfile(token: string, name: string): PlayerProfile {
  return { token, name, wins: 0, losses: 0, points: 0, rating: START_RATING }
}

export function applyGame(
  winner: PlayerProfile,
  loser: PlayerProfile,
  points: number,
): [PlayerProfile, PlayerProfile] {
  const [winnerRating, loserRating] = updatedRatings(winner.rating, loser.rating)
  return [
    { ...winner, wins: winner.wins + 1, points: winner.points + points, rating: winnerRating },
    { ...loser, losses: loser.losses + 1, rating: loserRating },
  ]
}

export function leaderboardRows(list: PlayerProfile[], limit = LEADERBOARD_SIZE): PlayerProfile[] {
  return [...list]
    .filter((p) => p.wins + p.losses > 0)
    .sort(
      (a, b) =>
        b.rating - a.rating ||
        b.wins - a.wins ||
        b.points - a.points ||
        a.name.localeCompare(b.name, 'tr'),
    )
    .slice(0, limit)
}
