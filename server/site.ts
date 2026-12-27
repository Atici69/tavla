import { DurableObject } from 'cloudflare:workers'
import { DEFAULT_CONTENT, cleanContent, type SiteContent } from '../src/site/content'

export interface SiteEnv { SITE: DurableObjectNamespace<SiteStore>; ADMIN_KEY?: string }

/** Yüklenebilecek dosya türleri ve en büyük boyut (Durable Object tek değer sınırının altında). */
const TYPES: Record<string, string> = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'video/mp4': 'mp4', 'video/webm': 'webm',
}
export const MAX_UPLOAD = 1_900_000

interface MediaInfo { id: string; type: string; size: number; name: string; at: number }

/** Ana sayfa içeriğini ve panelden yüklenen küçük görselleri tutar. */
export class SiteStore extends DurableObject<SiteEnv> {
  async content(): Promise<SiteContent> {
    return (await this.ctx.storage.get<SiteContent>('content')) ?? DEFAULT_CONTENT
  }
  async save(content: SiteContent): Promise<void> { await this.ctx.storage.put('content', content) }
  async reset(): Promise<void> { await this.ctx.storage.delete('content') }

  async addMedia(type: string, name: string, bytes: ArrayBuffer): Promise<MediaInfo> {
    const id = `${Date.now().toString(36)}${Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => b.toString(16).padStart(2, '0')).join('')}`
    const info: MediaInfo = { id, type, size: bytes.byteLength, name: name.slice(0, 80), at: Date.now() }
    await this.ctx.storage.put({ [`media:${id}`]: bytes, [`info:${id}`]: info })
    return info
  }
  async media(id: string): Promise<{ type: string; bytes: ArrayBuffer } | null> {
    const [info, bytes] = await Promise.all([this.ctx.storage.get<MediaInfo>(`info:${id}`), this.ctx.storage.get<ArrayBuffer>(`media:${id}`)])
    return info && bytes ? { type: info.type, bytes } : null
  }
  async listMedia(): Promise<MediaInfo[]> {
    return [...(await this.ctx.storage.list<MediaInfo>({ prefix: 'info:' })).values()].sort((a, b) => b.at - a.at)
  }
  async removeMedia(id: string): Promise<void> { await this.ctx.storage.delete([`media:${id}`, `info:${id}`]) }
}

async function sameSecret(given: string, expected: string): Promise<boolean> {
  const digest = async (text: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))
  const [a, b] = await Promise.all([digest(given), digest(expected)])
  return a.reduce((difference, byte, index) => difference | (byte ^ b[index]), 0) === 0
}

const noStore = { 'Cache-Control': 'no-store' }

/** Ana sayfa içeriği, panel API'si ve yüklenen görseller. Bu yollar dışında null döner. */
export async function siteFetch(request: Request, env: SiteEnv): Promise<Response | null> {
  const url = new URL(request.url)
  const store = () => env.SITE.get(env.SITE.idFromName('site'))

  const media = url.pathname.match(/^\/media\/u\/([a-z0-9]{6,40})$/)
  if (media) {
    const found = await store().media(media[1])
    if (!found) return new Response('Bulunamadı', { status: 404 })
    return new Response(found.bytes, { headers: { 'Content-Type': found.type, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' } })
  }
  if (url.pathname === '/api/site' && request.method === 'GET') {
    return Response.json(await store().content(), { headers: { 'Cache-Control': 'public, max-age=30' } })
  }
  if (!url.pathname.startsWith('/api/admin/')) return null

  if (!env.ADMIN_KEY || env.ADMIN_KEY.length < 8) return Response.json({ error: 'ADMIN_KEY ayarlanmamış' }, { status: 503, headers: noStore })
  const given = request.headers.get('Authorization')?.replace(/^Bearer /, '') ?? ''
  if (!(await sameSecret(given, env.ADMIN_KEY))) return Response.json({ error: 'Parola yanlış' }, { status: 401, headers: noStore })

  const path = url.pathname.slice('/api/admin/'.length)
  if (path === 'check') return Response.json({ ok: true }, { headers: noStore })
  if (path === 'content' && request.method === 'GET') return Response.json(await store().content(), { headers: noStore })
  if (path === 'content' && request.method === 'PUT') {
    const content = cleanContent(await request.json().catch(() => null))
    await store().save(content)
    return Response.json(content, { headers: noStore })
  }
  if (path === 'content' && request.method === 'DELETE') {
    await store().reset()
    return Response.json(DEFAULT_CONTENT, { headers: noStore })
  }
  if (path === 'media' && request.method === 'GET') return Response.json(await store().listMedia(), { headers: noStore })
  if (path === 'media' && request.method === 'POST') {
    const type = (request.headers.get('Content-Type') ?? '').split(';')[0].trim()
    if (!TYPES[type]) return Response.json({ error: 'Yalnızca JPG, PNG, WEBP, GIF, MP4 veya WEBM yüklenebilir.' }, { status: 415, headers: noStore })
    const bytes = await request.arrayBuffer()
    if (bytes.byteLength === 0 || bytes.byteLength > MAX_UPLOAD) {
      return Response.json({ error: 'Dosya en fazla 1,9 MB olabilir. Büyük videoları YouTube’a yükleyip bağlantısını ekle.' }, { status: 413, headers: noStore })
    }
    const info = await store().addMedia(type, decodeURIComponent(request.headers.get('X-File-Name') ?? ''), bytes)
    return Response.json({ ...info, url: `/media/u/${info.id}` }, { headers: noStore })
  }
  const remove = path.match(/^media\/([a-z0-9]{6,40})$/)
  if (remove && request.method === 'DELETE') {
    await store().removeMedia(remove[1])
    return Response.json({ ok: true }, { headers: noStore })
  }
  return Response.json({ error: 'Bilinmeyen istek' }, { status: 404, headers: noStore })
}
