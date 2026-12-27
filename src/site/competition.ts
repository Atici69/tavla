/** Turnuva tablosu, lig dönemleri, platform seviyesi ve günlük görevler: sunucu ve arayüzün ortak, saf hesapları. */

export const TOURNAMENT_SIZES = [8, 16, 32, 64] as const
export type TournamentSize = (typeof TOURNAMENT_SIZES)[number]
export const roundsOf = (size: number) => Math.log2(size)
/** Kazananın gideceği sonraki maç ve taraf. */
export const nextSlot = (round: number, slot: number) => ({ round: round + 1, slot: Math.floor(slot / 2), side: (slot % 2 === 0 ? 'a' : 'b') as 'a' | 'b' })
/** İlk tur eşleşmeleri: sıralanmış listede 1-2, 3-4 ... (liste önceden karıştırılır). */
export function firstRound(players: string[]): [string, string][] {
  const out: [string, string][] = []
  for (let i = 0; i + 1 < players.length; i += 2) out.push([players[i], players[i + 1]])
  return out
}
export const roundName = (round: number, size: number) => {
  const left = size / 2 ** round
  return left === 2 ? 'Final' : left === 4 ? 'Yarı final' : left === 8 ? 'Çeyrek final' : `Son ${left}`
}

export type Period = 'gun' | 'hafta' | 'ay'
const TR = 3 * 3_600_000
/** İstanbul saatine göre dönemin başlangıcı (gün 00:00, hafta pazartesi, ay 1'i). */
export function periodStart(period: Period, now = Date.now()): number {
  const d = new Date(now + TR)
  d.setUTCHours(0, 0, 0, 0)
  if (period === 'hafta') d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7))
  if (period === 'ay') d.setUTCDate(1)
  return d.getTime() - TR
}
export const dayKey = (now = Date.now()) => new Date(now + TR).toISOString().slice(0, 10)
export const weekKey = (now = Date.now()) => `h${dayKey(periodStart('hafta', now))}`

/** Puan: galibiyet 3, beraberlik 1. */
export const POINTS = { win: 3, draw: 1, loss: 0 } as const

/** Platform seviyesi: maç başına 10, galibiyet başına 15 deneyim puanı ve görev ödülleri. */
export const xpFor = (played: number, wins: number, quests: number) => played * 10 + wins * 15 + quests
export const levelOf = (xp: number) => Math.floor(Math.sqrt(Math.max(0, xp) / 50)) + 1
export const xpForLevel = (level: number) => 50 * (level - 1) ** 2

export interface Quest { id: string; period: 'gun' | 'hafta'; title: string; goal: number; xp: number }
export const QUESTS: Quest[] = [
  { id: 'uc-mac', period: 'gun', title: 'Herhangi bir oyunda 3 maç bitir', goal: 3, xp: 50 },
  { id: 'galibiyet', period: 'gun', title: 'Bir maç kazan', goal: 1, xp: 50 },
  { id: 'bulmaca', period: 'gun', title: 'Günün Sudoku ya da Kelime Bul bulmacasını çöz', goal: 1, xp: 50 },
  { id: 'iki-oyun', period: 'gun', title: 'Bugün 2 farklı oyun oyna', goal: 2, xp: 50 },
  { id: 'hafta-15', period: 'hafta', title: 'Bu hafta 15 maç bitir', goal: 15, xp: 150 },
  { id: 'hafta-4-oyun', period: 'hafta', title: 'Bu hafta 4 farklı oyun dene', goal: 4, xp: 150 },
]
export interface MatchLite { game: string; outcome: string; at: number }
/** Görevin ilerlemesi: dönemdeki maçlardan hesaplanır, ayrıca sayaç tutulmaz. */
export function progressOf(quest: Quest, matches: MatchLite[], now = Date.now()): number {
  const since = periodStart(quest.period, now)
  const list = matches.filter((m) => m.at >= since)
  const puzzles = list.filter((m) => m.game === 'sudoku' || m.game === 'kelime')
  const played = list.filter((m) => m.game !== 'sudoku' && m.game !== 'kelime')
  switch (quest.id) {
    case 'uc-mac': case 'hafta-15': return played.length
    case 'galibiyet': return played.filter((m) => m.outcome === 'win').length
    case 'bulmaca': return puzzles.filter((m) => m.outcome === 'win').length
    default: return new Set(list.map((m) => m.game)).size
  }
}
