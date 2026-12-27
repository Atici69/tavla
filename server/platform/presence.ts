import { DurableObject } from 'cloudflare:workers'

/** Bu süre içinde sinyal gelen oyuncu çevrimiçi sayılır (istemci 60 saniyede bir sinyal gönderir). */
export const ONLINE_MS = 2.5 * 60_000
export const PRESENCE_SHARDS = 8
export const PLACES = ['merkez', 'okey', '101', 'tavla', 'oyunlar'] as const
export type Place = (typeof PLACES)[number]

/** Oyuncu kimliğini sabit bir parçaya dağıtır; tek nesne darboğaz olmasın diye 8 parça. */
export function shardOf(id: string): number {
  let h = 0
  for (let i = 0; i < id.length; i += 1) h = (h * 31 + id.charCodeAt(i)) >>> 0
  return h % PRESENCE_SHARDS
}

/**
 * Çevrimiçi durumu yalnızca bellekte tutar: kalıcı veri yazmaz (maliyet yok).
 * Nesne yeniden başlarsa durum en geç bir sinyal aralığında yeniden dolar.
 */
export class Presence extends DurableObject {
  private seen = new Map<string, { place: Place; at: number }>()

  async ping(id: string, place: Place) {
    this.seen.set(id, { place, at: Date.now() })
    if (this.seen.size > 50_000) this.sweep()
  }

  async lookup(ids: string[]): Promise<Record<string, Place | null>> {
    const now = Date.now()
    return Object.fromEntries(ids.map((id) => {
      const s = this.seen.get(id)
      return [id, s && now - s.at < ONLINE_MS ? s.place : null]
    }))
  }

  /** Bu parçada şu an çevrimiçi görünen oyuncu sayısı, bulunduğu yere göre. */
  async count(): Promise<Record<string, number>> {
    this.sweep()
    const out: Record<string, number> = {}
    for (const s of this.seen.values()) out[s.place] = (out[s.place] ?? 0) + 1
    return out
  }

  private sweep() {
    const now = Date.now()
    for (const [id, s] of this.seen) if (now - s.at >= ONLINE_MS) this.seen.delete(id)
  }
}

export interface PresenceEnv { PRESENCE?: DurableObjectNamespace<Presence> }

export async function pingPresence(env: PresenceEnv, id: string, place: Place) {
  if (!env.PRESENCE) return
  await env.PRESENCE.get(env.PRESENCE.idFromName(`p${shardOf(id)}`)).ping(id, place)
}

export async function lookupPresence(env: PresenceEnv, ids: string[]): Promise<Record<string, Place | null>> {
  if (!env.PRESENCE || !ids.length) return {}
  const groups = new Map<number, string[]>()
  for (const id of ids) groups.set(shardOf(id), [...(groups.get(shardOf(id)) ?? []), id])
  const parts = await Promise.all([...groups].map(([shard, list]) => env.PRESENCE!.get(env.PRESENCE!.idFromName(`p${shard}`)).lookup(list)))
  return Object.assign({}, ...parts)
}

/** Tüm parçalardaki çevrimiçi oyuncu sayısı, yere göre (yönetim paneli için). */
export async function countPresence(env: PresenceEnv): Promise<Record<string, number>> {
  if (!env.PRESENCE) return {}
  const parts = await Promise.all(Array.from({ length: PRESENCE_SHARDS }, (_, shard) => env.PRESENCE!.get(env.PRESENCE!.idFromName(`p${shard}`)).count().catch(() => ({} as Record<string, number>))))
  const out: Record<string, number> = {}
  for (const part of parts) for (const [place, n] of Object.entries(part)) out[place] = (out[place] ?? 0) + n
  return out
}
