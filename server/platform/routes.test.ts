import { describe, expect, it } from 'vitest'
import { memoryD1 } from '../../test/d1-sqlite'
import { cleanPlayerName, platformFetch } from './routes'

const OKEY = 'aaaaaaaa-bbbb-cccc-dddd-000000000001'
const req = (path: string, init: RequestInit & { cookie?: string } = {}) =>
  new Request(`https://ultraentegre.site/api/platform/${path}`, { ...init, headers: { ...(init.cookie ? { Cookie: init.cookie } : {}), 'Content-Type': 'application/json' } })

describe('platform API', () => {
  it('misafir girişi oturum çerezi verir; ben isteği aynı oyuncuyu döner', async () => {
    const env = { DB: memoryD1() }
    const res = (await platformFetch(req('misafir', { method: 'POST', body: JSON.stringify({ okey: OKEY, tavla: 'tavla-anahtari-0000000000000001' }) }), env))!
    const cookie = res.headers.get('Set-Cookie')!
    expect(cookie).toMatch(/^oyuncu=[0-9a-f]{64}; Path=\/; HttpOnly; Secure; SameSite=Lax/)
    const me = await res.json<{ id: string; tokens: { okey: string } }>()
    expect(me.tokens.okey).toBe(OKEY)
    const again = await (await platformFetch(req('ben', { cookie: cookie.split(';')[0] }), env))!.json<{ id: string }>()
    expect(again.id).toBe(me.id)
  })

  it('ad ve avatar değişir; uygunsuz ad ve listede olmayan avatar reddedilir', async () => {
    const env = { DB: memoryD1() }
    const res = (await platformFetch(req('misafir', { method: 'POST', body: JSON.stringify({ okey: OKEY }) }), env))!
    const cookie = res.headers.get('Set-Cookie')!.split(';')[0]
    const ok = await platformFetch(req('ben', { method: 'PATCH', cookie, body: JSON.stringify({ name: 'Yakup', avatar: '🦁' }) }), env)
    expect(await ok!.json()).toMatchObject({ name: 'Yakup', avatar: '🦁' })
    expect((await platformFetch(req('ben', { method: 'PATCH', cookie, body: JSON.stringify({ name: 'salak' }) }), env))!.status).toBe(400)
    expect((await platformFetch(req('ben', { method: 'PATCH', cookie, body: JSON.stringify({ avatar: '<img>' }) }), env))!.status).toBe(400)
  })

  it('başka oyuncunun profili anahtarsız görünür; oturumsuz değişiklik yapılamaz', async () => {
    const env = { DB: memoryD1() }
    const me = await (await platformFetch(req('misafir', { method: 'POST', body: JSON.stringify({ okey: OKEY }) }), env))!.json<{ id: string }>()
    const view = await (await platformFetch(req(`oyuncu/${me.id}`), env))!.text()
    expect(view).not.toContain(OKEY)
    expect(view).not.toContain('tokens')
    expect((await platformFetch(req('ben', { method: 'PATCH', body: JSON.stringify({ name: 'Ali' }) }), env))!.status).toBe(401)
  })

  it('veritabanı bağlı değilse 503 döner, başka yollara karışmaz', async () => {
    expect((await platformFetch(req('ben'), {}))!.status).toBe(503)
    expect(await platformFetch(new Request('https://ultraentegre.site/api/okey/x'), {})).toBeNull()
  })

  it('ad temizleme', () => {
    expect(cleanPlayerName('  Yakup   Atıcı  ')).toBe('Yakup Atıcı')
    expect(cleanPlayerName('a')).toBeNull()
    expect(cleanPlayerName('aptal adam')).toBeNull()
  })
})

describe('sosyal API', () => {
  const join = async (env: { DB: D1Database }, okey: string) => {
    const res = (await platformFetch(req('misafir', { method: 'POST', body: JSON.stringify({ okey }) }), env))!
    return { cookie: res.headers.get('Set-Cookie')!.split(';')[0], me: await res.json<{ id: string }>() }
  }
  it('oturumsuz sosyal istek 401, oturumla arkadaş listesi ve davet kodu gelir', async () => {
    const env = { DB: memoryD1() }
    expect((await platformFetch(req('arkadaslar'), env))!.status).toBe(401)
    const a = await join(env, OKEY)
    const b = await join(env, 'aaaaaaaa-bbbb-cccc-dddd-000000000002')
    const send = await platformFetch(req('arkadaslar/istek', { method: 'POST', cookie: a.cookie, body: JSON.stringify({ id: b.me.id }) }), env)
    expect(await send!.json()).toEqual({ status: 'bekliyor' })
    const list = await (await platformFetch(req('arkadaslar', { cookie: b.cookie }), env))!.json<{ friends: { id: string; incoming: boolean }[]; invite: string }>()
    expect(list.friends[0]).toMatchObject({ id: a.me.id, incoming: true })
    expect(list.invite).toMatch(/^[A-Z2-9]{8}$/)
    const bad = await platformFetch(req('arkadaslar/istek', { method: 'POST', cookie: a.cookie, body: JSON.stringify({ id: 'yok' }) }), env)
    expect(bad!.status).toBe(400)
    const notes = await (await platformFetch(req('bildirimler', { cookie: b.cookie }), env))!.json<{ unseen: number }>()
    expect(notes.unseen).toBe(1)
  })
})
