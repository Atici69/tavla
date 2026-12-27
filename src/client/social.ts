import { load, save } from './storage'
import type { BackgammonDifficulty } from '../shared/bot'

export interface Friend { id: string; name: string; added: number }

const FRIENDS = 'tavla-arkadaslar'
const SOLO = 'tavla-bilgisayar'

/** Arkadaş listesi bu tarayıcıda tutulur; sunucuya yalnızca herkese açık kimlikle soru gider. */
export function readFriends(): Friend[] {
  try {
    const list = JSON.parse(load(FRIENDS) || '[]') as Friend[]
    return Array.isArray(list) ? list.filter((f) => typeof f?.id === 'string' && /^[a-z2-9]{10}$/.test(f.id)).slice(0, 50) : []
  } catch { return [] }
}

export function addFriend(id: string, name: string): Friend[] {
  if (!/^[a-z2-9]{10}$/.test(id)) return readFriends()
  const list = [{ id, name: name.slice(0, 20) || 'Oyuncu', added: Date.now() }, ...readFriends().filter((f) => f.id !== id)].slice(0, 50)
  save(FRIENDS, JSON.stringify(list))
  return list
}

export function removeFriend(id: string): Friend[] {
  const list = readFriends().filter((f) => f.id !== id)
  save(FRIENDS, JSON.stringify(list))
  return list
}

export const isFriend = (id: string | null | undefined) => !!id && readFriends().some((f) => f.id === id)

export type SoloStats = Record<BackgammonDifficulty, { wins: number; losses: number }>

export function readSolo(): SoloStats {
  const blank: SoloStats = { easy: { wins: 0, losses: 0 }, medium: { wins: 0, losses: 0 }, hard: { wins: 0, losses: 0 } }
  try {
    const saved = JSON.parse(load(SOLO) || '{}') as Partial<SoloStats>
    for (const level of ['easy', 'medium', 'hard'] as const) {
      const row = saved[level]
      if (row && Number.isFinite(row.wins) && Number.isFinite(row.losses)) blank[level] = { wins: row.wins, losses: row.losses }
    }
  } catch { /* bozuk kayıt sıfırdan başlar */ }
  return blank
}

export function recordSolo(level: BackgammonDifficulty, won: boolean) {
  const stats = readSolo()
  stats[level] = { wins: stats[level].wins + (won ? 1 : 0), losses: stats[level].losses + (won ? 0 : 1) }
  save(SOLO, JSON.stringify(stats))
}

/** Toplam pip (kalan yol) sayısı. */
export function pipCount(points: { owner: string | null; count: number }[], bar: number, player: 'white' | 'black'): number {
  const onBoard = points.reduce((sum, p, index) => (p.owner === player ? sum + (player === 'white' ? 24 - index : index + 1) * p.count : sum), 0)
  return onBoard + bar * 25
}
