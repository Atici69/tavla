import type { Action, View } from './match'

export const STAKES = [100, 500, 2500]
export const START_CHIPS = 5000
export const DAILY_BONUS = 1000

export interface Profile { name: string; chips: number; wins: number; played: number; bonusDay: string; bonusReady?: boolean }
export interface ChatLine { seat: number; name: string; text: string; at: number }
export type ClientMessage = { t: 'action'; action: Action } | { t: 'chat'; text: string } | { t: 'next' }
export type ServerMessage =
  | { t: 'state'; view: View; names: string[]; chat: ChatLine[]; stake: number; deadline: number }
  | { t: 'error' | 'fatal'; message: string }
