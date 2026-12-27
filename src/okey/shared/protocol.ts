import type { Action, View } from './match'
import type { PlayState } from '../../site/playtime'
import type { Daily } from '../../site/rewards'

export const STAKES = [100, 500, 2500]
export const START_CHIPS = 5000
export const DAILY_BONUS = 1000

export interface Profile {
  name: string; chips: number; wins: number; played: number; bonusDay: string; bonusReady?: boolean; play?: PlayState
  streak?: number; wheelDay?: string; daily?: Daily; xp?: number; level?: number; gifts?: string[]
}
/** Sunucunun /api/okey/* yanıtı: profil ve ödül durumları. */
export interface ProfileView extends Profile {
  bonusNext: number; wheelReady: boolean; prize: number | null
  quests: { id: string; title: string; goal: number; reward: number; progress: number; done: boolean }[]
  levelFrom: number; levelTo: number
  newYear: { theme: boolean; giftOpen: boolean; claimed: boolean; chips: number }
  award: number
}
/** Masada gösterilen oynama süresi ödülü durumu. awardAt, son ödülün geldiği an (bildirim bir kez gösterilir). */
export interface PlayInfo { ms: number; tier: number; chips: number; award: number; awardAt: number }
export interface ChatLine { seat: number; name: string; text: string; at: number }
export type ClientMessage = { t: 'action'; action: Action } | { t: 'chat'; text: string } | { t: 'next' }
export type ServerMessage =
  | { t: 'state'; view: View; names: string[]; pids?: (string | null)[]; chat: ChatLine[]; stake: number; deadline: number; play?: PlayInfo | null; totals?: import('./match').Totals | null }
  | { t: 'error' | 'fatal'; message: string }
