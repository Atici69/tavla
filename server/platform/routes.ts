import { cleanChat } from '../../src/site/chat'
import { AVATARS, createSession, endSession, guestFor, playerFromSession, profileOf, SESSION_DAYS, updatePlayer, type PlayerRow } from './players'

export interface PlatformEnv { DB?: D1Database }

export const SESSION_COOKIE = 'oyuncu'
export const readCookies = (request: Request) => Object.fromEntries((request.headers.get('Cookie') ?? '').split(';').map((c) => c.trim().split('=')).filter((p) => p.length === 2).map(([k, v]) => [k, decodeURIComponent(v)]))
export const sessionCookie = (value: string, maxAge = SESSION_DAYS * 86_400) => `${SESSION_COOKIE}=${encodeURIComponent(value)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`

const json = (data: unknown, status = 200, cookies: string[] = []) => {
  const headers = new Headers({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
  for (const c of cookies) headers.append('Set-Cookie', c)
  return new Response(JSON.stringify(data), { status, headers })
}

/** Oyuncunun kendi görünümü: profil + oyunların kullandığı anahtarlar (yalnızca sahibine verilir). */
async function selfView(db: D1Database, player: PlayerRow) {
  return { ...(await profileOf(db, player.id)), tokens: { okey: player.okey_token, tavla: player.tavla_token } }
}

/** Adı temizler: boşluklar toplanır, 16 karakterle sınırlanır, kaba sözcük kabul edilmez. */
export function cleanPlayerName(value: unknown): string | null {
  const name = String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, 16)
  if (name.length < 2) return null
  return cleanChat(name) === name ? name : null
}

/** /api/platform/* yolları: misafir oyuncu, ortak profil, oturum. Bu yollar dışında null döner. */
export async function platformFetch(request: Request, env: PlatformEnv): Promise<Response | null> {
  const url = new URL(request.url)
  if (!url.pathname.startsWith('/api/platform/')) return null
  const db = env.DB
  if (!db) return json({ error: 'Platform veritabanı bağlı değil.' }, 503)
  const path = url.pathname.slice('/api/platform/'.length)
  const raw = readCookies(request)[SESSION_COOKIE]
  const me = await playerFromSession(db, raw)

  if (path === 'misafir' && request.method === 'POST') {
    if (me) return json(await selfView(db, me))
    const body = await request.json<{ okey?: string; tavla?: string; name?: string }>().catch(() => ({} as { okey?: string; tavla?: string; name?: string }))
    const player = await guestFor(db, String(body.okey ?? ''), String(body.tavla ?? ''), cleanPlayerName(body.name) ?? 'Oyuncu')
    const session = await createSession(db, player.id)
    return json(await selfView(db, player), 200, [sessionCookie(session)])
  }
  if (path === 'ben' && request.method === 'GET') return json(me ? await selfView(db, me) : null)
  if (path === 'ben' && request.method === 'PATCH') {
    if (!me) return json({ error: 'Önce oyuncu olarak gir.' }, 401)
    const body = await request.json<{ name?: string; avatar?: string }>().catch(() => ({} as { name?: string; avatar?: string }))
    const change: { name?: string; avatar?: string } = {}
    if (body.name !== undefined) {
      const name = cleanPlayerName(body.name)
      if (!name) return json({ error: 'Ad 2 ile 16 karakter arasında olmalı ve uygunsuz sözcük içermemeli.' }, 400)
      change.name = name
    }
    if (body.avatar !== undefined) {
      if (!(AVATARS as readonly string[]).includes(body.avatar)) return json({ error: 'Bu avatar seçilemez.' }, 400)
      change.avatar = body.avatar
    }
    await updatePlayer(db, me.id, change)
    return json(await selfView(db, { ...me, ...change }))
  }
  if (path === 'cikis' && request.method === 'POST') {
    if (raw) await endSession(db, raw)
    return json({ ok: true }, 200, [sessionCookie('', 0)])
  }
  const other = path.match(/^oyuncu\/(p_[0-9a-f]{20})$/)
  if (other && request.method === 'GET') {
    const view = await profileOf(db, other[1])
    return view ? json(view) : json({ error: 'Oyuncu bulunamadı.' }, 404)
  }
  return json({ error: 'Bilinmeyen istek' }, 404)
}
