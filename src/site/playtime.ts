/** Oynama süresi ödülü: gün içinde masada geçen aktif süreye göre çip. Her gün (Türkiye saatiyle) sıfırlanır. */

export interface Tier { min: number; chips: number }

export const PLAY_TIERS: Tier[] = [
  { min: 1, chips: 100 },
  { min: 5, chips: 500 },
  { min: 10, chips: 1000 },
  { min: 20, chips: 5000 },
  { min: 30, chips: 10000 },
  { min: 45, chips: 20000 },
  { min: 60, chips: 35000 },
  { min: 90, chips: 60000 },
  { min: 120, chips: 100000 },
]

/** İki hamle arasında en fazla bu kadar süre sayılır; daha uzun ara verenin fazlası sayılmaz. */
export const MAX_GAP_MS = 120_000

export interface PlayState { day: string; ms: number; tier: number; at: number }

export const istanbulDay = (now: number) => new Date(now + 3 * 3600_000).toISOString().slice(0, 10)

/**
 * Masadan gelen süreyi ekler. Aynı oyuncu birden çok sekmede oynasa da bir dakika iki kez sayılmaz:
 * eklenen süre son bildirimden bu yana geçen gerçek süreyi aşamaz.
 */
export function addPlay(prev: PlayState | undefined, now: number, ms: number): { play: PlayState; award: number } {
  const day = istanbulDay(now)
  const play: PlayState = prev && prev.day === day ? { ...prev } : { day, ms: 0, tier: 0, at: 0 }
  let add = Math.max(0, Math.min(Number(ms) || 0, MAX_GAP_MS))
  if (play.at) add = Math.min(add, Math.max(0, now - play.at))
  play.ms += add
  play.at = now
  let award = 0
  while (play.tier < PLAY_TIERS.length && play.ms >= PLAY_TIERS[play.tier].min * 60_000) {
    award += PLAY_TIERS[play.tier].chips
    play.tier += 1
  }
  return { play, award }
}

/** Ekranda gösterilecek sonraki ödül; hepsi alındıysa null. */
export function nextTier(play: Pick<PlayState, 'ms' | 'tier'>): { chips: number; leftMs: number } | null {
  const tier = PLAY_TIERS[play.tier]
  return tier ? { chips: tier.chips, leftMs: Math.max(0, tier.min * 60_000 - play.ms) } : null
}
