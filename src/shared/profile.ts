export type MatchKind = 'single' | 'gammon' | 'backgammon' | 'resign' | 'drop'
export type MatchMode = 'friend' | 'quick' | 'salon'

/** Bir oyuncunun gözünden biten bir el. */
export interface MatchRecord {
  at: number
  opponent: string
  won: boolean
  points: number
  kind: MatchKind
  mode: MatchMode
}

export interface PlayerProfile {
  token: string
  name: string
  wins: number
  losses: number
  points: number
  rating: number
  /** Herkese açık kimlik (oyuncu anahtarının özetinden türetilir, anahtarı ele vermez). */
  id?: string
  gammons?: number
  backgammons?: number
  streak?: number
  bestStreak?: number
  peak?: number
  modes?: Partial<Record<MatchMode, number>>
  recent?: MatchRecord[]
}

export interface GameResult {
  winner: { token: string; name: string }
  loser: { token: string; name: string }
  points: number
}

/** Sonucun türü ve masanın nasıl açıldığı (profil ayrıntıları için). */
export interface GameMeta {
  kind: MatchKind
  mode: MatchMode
  at: number
}

export const START_RATING = 1000
export const LEADERBOARD_SIZE = 20
export const RECENT_SIZE = 10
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
  meta?: GameMeta,
): [PlayerProfile, PlayerProfile] {
  const [winnerRating, loserRating] = updatedRatings(winner.rating, loser.rating)
  const w: PlayerProfile = { ...winner, wins: winner.wins + 1, points: winner.points + points, rating: winnerRating }
  const l: PlayerProfile = { ...loser, losses: loser.losses + 1, rating: loserRating }
  if (!meta) return [w, l]
  const streak = (winner.streak ?? 0) + 1
  const record = (p: PlayerProfile, opponent: string, won: boolean): MatchRecord[] =>
    [{ at: meta.at, opponent, won, points: won ? points : 0, kind: meta.kind, mode: meta.mode }, ...(p.recent ?? [])].slice(0, RECENT_SIZE)
  const modes = (p: PlayerProfile) => ({ ...(p.modes ?? {}), [meta.mode]: (p.modes?.[meta.mode] ?? 0) + 1 })
  return [
    {
      ...w,
      gammons: (winner.gammons ?? 0) + (meta.kind === 'gammon' ? 1 : 0),
      backgammons: (winner.backgammons ?? 0) + (meta.kind === 'backgammon' ? 1 : 0),
      streak,
      bestStreak: Math.max(winner.bestStreak ?? 0, streak),
      peak: Math.max(winner.peak ?? winner.rating, winnerRating),
      modes: modes(winner),
      recent: record(winner, loser.name, true),
    },
    { ...l, streak: 0, peak: loser.peak ?? loser.rating, modes: modes(loser), recent: record(loser, winner.name, false) },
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

/** Önbellekteki liderlik listesine değişen profilleri işler. */
export function mergeLeaderboard(cached: PlayerProfile[], changed: PlayerProfile[], limit = 50): PlayerProfile[] {
  const byToken = new Map(cached.map((p) => [p.token, p]))
  for (const p of changed) byToken.set(p.token, p)
  return leaderboardRows([...byToken.values()], limit)
}

const ID_ALPHABET = 'abcdefghijkmnpqrstuvwxyz23456789'

/** Oyuncu anahtarından geri döndürülemeyen, 10 karakterlik herkese açık kimlik. */
export async function publicIdOf(token: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`tavla:${token}`)))
  return Array.from(digest.slice(0, 10), (b) => ID_ALPHABET[b % ID_ALPHABET.length]).join('')
}

export const isPublicId = (value: string) => /^[a-z2-9]{10}$/.test(value)

export interface Badge { id: string; icon: string; title: string; detail: string; earned: boolean }

/** Başarı rozetleri profildeki sayılardan hesaplanır; ayrıca saklanmaz. */
export function badgesOf(p: Pick<PlayerProfile, 'wins' | 'losses' | 'rating'> & Partial<PlayerProfile>, extra: { beatHardBot?: boolean } = {}): Badge[] {
  const games = p.wins + p.losses
  const list: [string, string, string, string, boolean][] = [
    ['ilk', '🥉', 'İlk galibiyet', 'Online bir eli kazan', p.wins >= 1],
    ['on', '🥈', 'On galibiyet', 'Online 10 el kazan', p.wins >= 10],
    ['elli', '🥇', 'Elli galibiyet', 'Online 50 el kazan', p.wins >= 50],
    ['mars', '🎯', 'Mars', 'Rakibi mars et', (p.gammons ?? 0) >= 1],
    ['katmerli', '💥', 'Katmerli mars', 'Rakibi katmerli mars et', (p.backgammons ?? 0) >= 1],
    ['seri3', '🔥', 'Seri', 'Üst üste 3 el kazan', (p.bestStreak ?? 0) >= 3],
    ['seri5', '⚡', 'Durdurulamaz', 'Üst üste 5 el kazan', (p.bestStreak ?? 0) >= 5],
    ['yuz', '🎲', 'Kahvehane müdavimi', 'Online 100 el oyna', games >= 100],
    ['usta', '👑', 'Usta', 'Puanını 1200’e çıkar', Math.max(p.peak ?? 0, p.rating) >= 1200],
    ['bilgisayar', '🤖', 'Makineyi yen', 'Bilgisayarı zor seviyede yen', Boolean(extra.beatHardBot)],
  ]
  return list.map(([id, icon, title, detail, earned]) => ({ id, icon, title, detail, earned }))
}

export const MODE_LABEL: Record<MatchMode, string> = { friend: 'Arkadaşla', quick: 'Rastgele rakip', salon: 'Salon' }

/** En çok oynanan mod; hiç oyun yoksa null. */
export function favouriteMode(modes: PlayerProfile['modes']): MatchMode | null {
  const entries = Object.entries(modes ?? {}).filter(([, n]) => (n ?? 0) > 0) as [MatchMode, number][]
  if (!entries.length) return null
  return entries.sort((a, b) => b[1] - a[1])[0][0]
}

/** Herkese gösterilebilen profil: anahtar ve maç listesi çıkarılır. */
export function publicProfile(p: PlayerProfile) {
  const { token: _token, recent: _recent, ...rest } = p
  return rest
}
