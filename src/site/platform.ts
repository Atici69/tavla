/** Ortak platform oyuncusu (istemci tarafı). Tarayıcının mevcut oyun anahtarlarıyla misafir olarak bağlanır. */
import { playerToken as okeyToken } from '../okey/table/player'
import { playerToken as tavlaToken } from '../client/storage'

export interface PlatformProfile {
  id: string; name: string; avatar: string; signedIn: boolean; since: number
  games: { game: string; played: number; wins: number }[]
  badges: { badge: string; at: number }[]
  recent: { id: string; game: string; outcome: 'win' | 'loss' | 'draw'; score: number; at: number }[]
  tokens?: { okey: string | null; tavla: string | null }
  xp?: number; level?: number
}
export const AVATARS = ['🦁', '🐺', '🦊', '🐻', '🐯', '🦅', '🐬', '🐢', '🦉', '🐎', '🌙', '⭐', '🔥', '🍀', '🎲', '♟️']

const write = (key: string, value: string) => { try { localStorage.setItem(key, value) } catch { /* gizli sekme */ } }
const read = (key: string) => { try { return localStorage.getItem(key) ?? '' } catch { return '' } }

let joining: Promise<PlatformProfile | null> | null = null

/** Oyuncuyu platforma bağlar (oturum yoksa misafir açılır) ve oyunların anahtarlarını eşitler. */
export function joinPlatform(): Promise<PlatformProfile | null> {
  joining ??= fetch('/api/platform/misafir', {
    method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ okey: okeyToken(), tavla: tavlaToken(), name: read('arena-name') || read('tavla-name') }),
  })
    .then((r) => (r.ok ? r.json() as Promise<PlatformProfile> : null))
    .then((p) => {
      if (p?.tokens?.okey) write('arena-token', p.tokens.okey)
      if (p?.tokens?.tavla) write('tavla-token', p.tokens.tavla)
      return p
    })
    .catch(() => null)
  return joining
}

export async function updateProfile(change: { name?: string; avatar?: string }): Promise<{ profile?: PlatformProfile; error?: string }> {
  const r = await fetch('/api/platform/ben', { method: 'PATCH', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(change) })
  const data = await r.json().catch(() => ({ error: 'Kaydedilemedi.' }))
  if (!r.ok) return { error: (data as { error?: string }).error ?? 'Kaydedilemedi.' }
  const profile = data as PlatformProfile
  if (change.name) { write('arena-name', profile.name); write('tavla-name', profile.name) }
  return { profile }
}
