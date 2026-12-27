import { DurableObject } from 'cloudflare:workers'
import { cleanReport, salonsFor, salonView, type SalonGame, type TableInfo } from '../src/site/salons'

export interface SalonEnv { SALONS: DurableObjectNamespace<SalonDirectory> }

/** Bu süreden eski ve oyuncusu görünen kayıtlar, masa kapanmış sayılıp boş gösterilir. */
const STALE_MS = 15 * 60_000

/** Salonlardaki masaların doluluk bilgisini tutar. Masalar her değişiklikte buraya bildirir. */
export class SalonDirectory extends DurableObject<SalonEnv> {
  async report(raw: unknown): Promise<void> {
    const info = cleanReport(raw)
    if (!info) return
    const key = `t:${info.game}:${info.code}`
    if (info.players.length === 0) await this.ctx.storage.delete(key)
    else await this.ctx.storage.put(key, info)
  }

  /** Salon dışı (davet, rastgele) masalar dahil, şu an dolu görünen masa ve oyuncu sayısı. */
  async live(game: SalonGame) {
    const now = Date.now()
    const rows = [...(await this.ctx.storage.list<TableInfo>({ prefix: `t:${game}:` })).values()].filter((t) => now - t.at < STALE_MS)
    return {
      players: rows.reduce((sum, t) => sum + t.players.length, 0),
      tables: rows.length,
      playing: rows.filter((t) => t.playing).length,
    }
  }

  /** Bütün oyunların şu an dolu görünen masaları (yönetim paneli için). */
  async all(): Promise<TableInfo[]> {
    const now = Date.now()
    return [...(await this.ctx.storage.list<TableInfo>({ prefix: 't:' })).values()].filter((t) => now - t.at < STALE_MS)
  }

  async list(game: SalonGame) {
    const now = Date.now()
    const rows = [...(await this.ctx.storage.list<TableInfo>({ prefix: `t:${game}:` })).values()].filter((t) => now - t.at < STALE_MS)
    return salonsFor(game).map((salon) => salonView(salon, rows))
  }
}

const directory = (env: SalonEnv) => env.SALONS.get(env.SALONS.idFromName('salonlar'))

/** Masaların doluluk bildirimi; oyunu asla bozmaz. */
export async function reportTable(env: SalonEnv, info: { game: SalonGame; code: string; players: string[]; playing: boolean }) {
  try { await directory(env).report(info) } catch (error) { console.error('salon raporu', error) }
}

/** Lobi için canlı sayılar; okunamazsa sıfır döner. */
export async function liveTables(env: SalonEnv, game: SalonGame) {
  try { return await directory(env).live(game) } catch { return { players: 0, tables: 0, playing: 0 } }
}

export async function salonFetch(request: Request, env: SalonEnv): Promise<Response | null> {
  const url = new URL(request.url)
  const match = url.pathname.match(/^\/api\/salonlar\/(okey|101|tavla)$/)
  if (!match) return null
  return Response.json(await directory(env).list(match[1] as SalonGame), { headers: { 'Cache-Control': 'no-store' } })
}

/** Yönetim paneli için tüm salon masaları; okunamazsa boş liste. */
export async function allSalonTables(env: SalonEnv): Promise<TableInfo[]> {
  try { return await directory(env).all() } catch { return [] }
}
