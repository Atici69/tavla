/** Ödül döngüsü: artan günlük bonus, şans çarkı, günlük görevler, seviye, haftalık sıralama ve yılbaşı hediyesi. */
import { istanbulDay } from './playtime'

export const BONUS_STEPS = [1000, 1500, 2000, 2500, 3000, 4000, 5000]
export const bonusFor = (streak: number) => BONUS_STEPS[Math.min(Math.max(streak, 1), BONUS_STEPS.length) - 1]

export const yesterdayOf = (day: string) => new Date(Date.parse(`${day}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10)

/** Pazartesi başlayan hafta (Türkiye saati); hafta kimliği o pazartesinin tarihidir. */
export function weekOf(now: number): string {
  const day = istanbulDay(now)
  const date = new Date(`${day}T00:00:00Z`)
  const back = (date.getUTCDay() + 6) % 7
  return new Date(date.getTime() - back * 86_400_000).toISOString().slice(0, 10)
}

export const WHEEL: { chips: number; weight: number }[] = [
  { chips: 100, weight: 30 }, { chips: 250, weight: 25 }, { chips: 500, weight: 20 }, { chips: 1000, weight: 13 },
  { chips: 2500, weight: 8 }, { chips: 5000, weight: 3 }, { chips: 10000, weight: 1 },
]
/** random: 0 ile 1 arası. */
export function spinIndex(random: number): number {
  const total = WHEEL.reduce((s, w) => s + w.weight, 0)
  let r = Math.min(Math.max(random, 0), 0.999999) * total
  for (let i = 0; i < WHEEL.length; i += 1) { r -= WHEEL[i].weight; if (r < 0) return i }
  return WHEEL.length - 1
}

export interface Daily { day: string; hands: number; wins: number; done: string[] }
export const QUESTS = [
  { id: 'el3', title: '3 el oyna', goal: 3, reward: 500, of: (d: Daily) => d.hands },
  { id: 'kazan1', title: '1 el kazan', goal: 1, reward: 1000, of: (d: Daily) => d.wins },
  { id: 'dk10', title: '10 dakika oyna', goal: 10, reward: 750, of: (_d: Daily, playMin: number) => playMin },
] as const

export const freshDaily = (day: string, prev?: Daily): Daily => (prev && prev.day === day ? prev : { day, hands: 0, wins: 0, done: [] })

/** Tamamlanan ama ödülü verilmemiş görevleri işaretler, toplam ödülü döner. */
export function settleQuests(daily: Daily, playMin: number): number {
  let award = 0
  for (const q of QUESTS) {
    if (!daily.done.includes(q.id) && q.of(daily, playMin) >= q.goal) { daily.done.push(q.id); award += q.reward }
  }
  return award
}

export const XP_HAND = 10
export const XP_WIN = 30
export const levelOf = (xp: number) => Math.floor(Math.sqrt(Math.max(xp, 0) / 50)) + 1
export const xpForLevel = (level: number) => (level - 1) ** 2 * 50
export const levelReward = (level: number) => level * 500

/** Yılbaşı etkinliği: tema 27 Aralık–2 Ocak, hediye 31 Aralık–1 Ocak (Türkiye saati). */
export const NEW_YEAR = { id: 'yilbasi2027', themeFrom: '2026-12-27', themeTo: '2027-01-02', giftFrom: '2026-12-31', giftTo: '2027-01-01', chips: 2027 }
export const newYearState = (now: number) => {
  const day = istanbulDay(now)
  return { theme: day >= NEW_YEAR.themeFrom && day <= NEW_YEAR.themeTo, giftOpen: day >= NEW_YEAR.giftFrom && day <= NEW_YEAR.giftTo, day }
}
