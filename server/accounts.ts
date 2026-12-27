import { DurableObject } from 'cloudflare:workers'
import { forgetPlayer, type PrivacyEnv } from './platform/privacy'
import { createSession, linkProvider, playerFromSession } from './platform/players'
import { SESSION_COOKIE, sessionCookie } from './platform/routes'
import { logError } from './monitor'

export interface AccountEnv {
  ACCOUNTS: DurableObjectNamespace<AccountStore>
  DB?: D1Database
  GOOGLE_CLIENT_ID?: string
  GOOGLE_CLIENT_SECRET?: string
  FACEBOOK_APP_ID?: string
  FACEBOOK_APP_SECRET?: string
}

type Provider = 'google' | 'facebook'
export interface Account {
  id: string
  provider: Provider
  name: string
  avatar: string
  /** Oyunlardaki çip, puan ve liderlik kaydının anahtarları. Girişten önceki tarayıcı kaydı korunur. */
  tokens: { okey: string; tavla: string }
  created: number
}
export interface PublicAccount { name: string; avatar: string; provider: Provider; tokens: Account['tokens'] }

const SESSION_DAYS = 60
const random = (bytes: number) => Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) => b.toString(16).padStart(2, '0')).join('')
const OKEY_TOKEN = /^[a-z0-9-]{16,64}$/i
const TAVLA_TOKEN = /^[\x21-\x7e]{16,80}$/

/** Hesaplar ve oturumlar. Şifre tutulmaz; giriş Google veya Facebook üzerinden yapılır. */
export class AccountStore extends DurableObject<AccountEnv> {
  async signIn(provider: Provider, subject: string, name: string, avatar: string, browser: { okey?: string; tavla?: string }): Promise<string> {
    const key = `a:${provider}:${subject}`
    let account = await this.ctx.storage.get<Account>(key)
    if (!account) {
      account = {
        id: `${provider}:${subject}`,
        provider,
        name,
        avatar,
        // İlk girişte bu tarayıcıdaki çipler ve puan hesaba bağlanır, hiçbiri silinmez.
        tokens: {
          okey: browser.okey && OKEY_TOKEN.test(browser.okey) ? browser.okey : crypto.randomUUID(),
          tavla: browser.tavla && TAVLA_TOKEN.test(browser.tavla) ? browser.tavla : random(16),
        },
        created: Date.now(),
      }
    } else {
      account = { ...account, name: account.name || name, avatar }
    }
    await this.ctx.storage.put(key, account)
    const session = random(32)
    await this.ctx.storage.put(`s:${session}`, { key, until: Date.now() + SESSION_DAYS * 86_400_000 })
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(Date.now() + 86_400_000)
    return session
  }

  /** Günde bir kez süresi geçmiş oturumları siler. */
  async alarm() {
    const now = Date.now()
    const sessions = await this.ctx.storage.list<{ until: number }>({ prefix: 's:', limit: 5000 })
    const expired = [...sessions].filter(([, s]) => s.until < now).map(([key]) => key)
    for (let i = 0; i < expired.length; i += 128) await this.ctx.storage.delete(expired.slice(i, i + 128))
    await this.ctx.storage.setAlarm(now + 86_400_000)
  }

  /** Yönetici yedeği: hesaplar (oturumlar hariç). */
  async exportAll(): Promise<Record<string, Account>> {
    return Object.fromEntries(await this.ctx.storage.list<Account>({ prefix: 'a:' }))
  }

  async me(session: string): Promise<PublicAccount | null> {
    const found = await this.ctx.storage.get<{ key: string; until: number }>(`s:${session}`)
    if (!found || found.until < Date.now()) return null
    const account = await this.ctx.storage.get<Account>(found.key)
    return account ? { name: account.name, avatar: account.avatar, provider: account.provider, tokens: account.tokens } : null
  }

  async signOut(session: string): Promise<void> { await this.ctx.storage.delete(`s:${session}`) }

  /** Hesabı ve oturumu siler. Oyun içi çip ve puan kaydı tarayıcıda kalmaya devam eder. */
  async remove(session: string): Promise<boolean> {
    const found = await this.ctx.storage.get<{ key: string }>(`s:${session}`)
    if (!found) return false
    await this.ctx.storage.delete([found.key, `s:${session}`])
    return true
  }
}

const store = (env: AccountEnv) => env.ACCOUNTS.get(env.ACCOUNTS.idFromName('hesaplar'))
const cookies = (request: Request) => Object.fromEntries((request.headers.get('Cookie') ?? '').split(';').map((c) => c.trim().split('=')).filter((p) => p.length === 2).map(([k, v]) => [k, decodeURIComponent(v)]))
const cookie = (name: string, value: string, maxAge: number) => `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`
const safeReturn = (value: string | null) => (value && value.startsWith('/') && !value.startsWith('//') ? value.slice(0, 200) : '/')

export function providers(env: AccountEnv) {
  return { google: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET), facebook: Boolean(env.FACEBOOK_APP_ID && env.FACEBOOK_APP_SECRET) }
}

function redirect(location: string, setCookies: string[] = []) {
  const headers = new Headers({ Location: location, 'Cache-Control': 'no-store' })
  for (const c of setCookies) headers.append('Set-Cookie', c)
  return new Response(null, { status: 302, headers })
}

interface Pending { state: string; provider: Provider; back: string; okey: string; tavla: string }

async function profileFrom(provider: Provider, code: string, redirectUri: string, env: AccountEnv) {
  if (provider === 'google') {
    const token = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ code, client_id: env.GOOGLE_CLIENT_ID!, client_secret: env.GOOGLE_CLIENT_SECRET!, redirect_uri: redirectUri, grant_type: 'authorization_code' }),
    }).then((r) => r.json<{ access_token?: string }>())
    if (!token.access_token) throw new Error('Google girişi tamamlanamadı.')
    const user = await fetch('https://openidconnect.googleapis.com/v1/userinfo', { headers: { Authorization: `Bearer ${token.access_token}` } }).then((r) => r.json<{ sub?: string; name?: string; given_name?: string; picture?: string }>())
    if (!user.sub) throw new Error('Google hesabı okunamadı.')
    return { subject: user.sub, name: user.given_name || user.name || 'Oyuncu', avatar: user.picture ?? '' }
  }
  const tokenUrl = new URL('https://graph.facebook.com/v21.0/oauth/access_token')
  tokenUrl.search = new URLSearchParams({ client_id: env.FACEBOOK_APP_ID!, client_secret: env.FACEBOOK_APP_SECRET!, redirect_uri: redirectUri, code }).toString()
  const token = await fetch(tokenUrl).then((r) => r.json<{ access_token?: string }>())
  if (!token.access_token) throw new Error('Facebook girişi tamamlanamadı.')
  const meUrl = new URL('https://graph.facebook.com/v21.0/me')
  meUrl.search = new URLSearchParams({ fields: 'id,first_name,name,picture.type(normal)', access_token: token.access_token }).toString()
  const user = await fetch(meUrl).then((r) => r.json<{ id?: string; first_name?: string; name?: string; picture?: { data?: { url?: string } } }>())
  if (!user.id) throw new Error('Facebook hesabı okunamadı.')
  return { subject: user.id, name: user.first_name || user.name || 'Oyuncu', avatar: user.picture?.data?.url ?? '' }
}

/** /auth/* ve /api/me yolları. Bunlar dışında null döner. */
export async function accountFetch(request: Request, env: AccountEnv): Promise<Response | null> {
  const url = new URL(request.url)
  const path = url.pathname
  const jar = cookies(request)
  const json = (data: unknown, status = 200, extra: string[] = []) => {
    const headers = new Headers({ 'Cache-Control': 'no-store', 'Content-Type': 'application/json' })
    for (const c of extra) headers.append('Set-Cookie', c)
    return new Response(JSON.stringify(data), { status, headers })
  }

  if (path === '/api/me') {
    const enabled = providers(env)
    const account = jar.oturum ? await store(env).me(jar.oturum) : null
    return json({ account, providers: enabled })
  }

  const start = path.match(/^\/auth\/(google|facebook)$/)
  if (start) {
    const provider = start[1] as Provider
    if (!providers(env)[provider]) return redirect('/?giris=kapali')
    const state = random(16)
    const pending: Pending = {
      state, provider, back: safeReturn(url.searchParams.get('geri')),
      okey: (url.searchParams.get('okey') ?? '').slice(0, 64), tavla: (url.searchParams.get('tavla') ?? '').slice(0, 80),
    }
    const redirectUri = `${url.origin}/auth/${provider}/donus`
    const target = provider === 'google'
      ? new URL('https://accounts.google.com/o/oauth2/v2/auth')
      : new URL('https://www.facebook.com/v21.0/dialog/oauth')
    target.search = new URLSearchParams(provider === 'google'
      ? { client_id: env.GOOGLE_CLIENT_ID!, redirect_uri: redirectUri, response_type: 'code', scope: 'openid profile', state, prompt: 'select_account' }
      : { client_id: env.FACEBOOK_APP_ID!, redirect_uri: redirectUri, response_type: 'code', scope: 'public_profile', state }).toString()
    return redirect(target.toString(), [cookie('giris', JSON.stringify(pending), 600)])
  }

  const back = path.match(/^\/auth\/(google|facebook)\/donus$/)
  if (back) {
    const provider = back[1] as Provider
    let pending: Pending | null = null
    try { pending = JSON.parse(jar.giris ?? 'null') as Pending } catch { pending = null }
    const clear = cookie('giris', '', 0)
    const code = url.searchParams.get('code')
    if (!pending || pending.provider !== provider || pending.state !== url.searchParams.get('state') || !code || !providers(env)[provider]) {
      return redirect('/?giris=hata', [clear])
    }
    try {
      const profile = await profileFrom(provider, code, `${url.origin}/auth/${provider}/donus`, env)
      const session = await store(env).signIn(provider, profile.subject, profile.name.slice(0, 20), profile.avatar.slice(0, 500), { okey: pending.okey, tavla: pending.tavla })
      const extra: string[] = []
      if (env.DB) {
        // Ortak platform oyuncusu: Google/Facebook hesabı, çiplerin bağlı olduğu oyuncuya bağlanır.
        try {
          const account = await store(env).me(session)
          const current = await playerFromSession(env.DB, jar[SESSION_COOKIE])
          const player = await linkProvider(env.DB, provider, profile.subject, profile.name.slice(0, 16), '', current, account?.tokens ?? {})
          extra.push(sessionCookie(await createSession(env.DB, player.id)))
        } catch (error) { console.error('platform girişi', error) }
      }
      return redirect(pending.back, [clear, cookie('oturum', session, 60 * 86_400), ...extra])
    } catch (error) {
      console.error('giriş', error)
      await logError(env, `giriş ${provider}`, error)
      return redirect('/?giris=hata', [clear])
    }
  }

  if (path === '/auth/cikis' && request.method === 'POST') {
    if (jar.oturum) await store(env).signOut(jar.oturum)
    return json({ ok: true }, 200, [cookie('oturum', '', 0), sessionCookie('', 0)])
  }
  if (path === '/auth/hesap-sil' && request.method === 'POST') {
    const removed = jar.oturum ? await store(env).remove(jar.oturum) : false
    // KVKK: hesapla birlikte ortak platform kaydı ve oyun profilleri de silinir.
    if (removed && env.DB) {
      const player = await playerFromSession(env.DB, jar[SESSION_COOKIE])
      if (player) await forgetPlayer(env as PrivacyEnv, player).catch((error) => console.error('veri silme', error))
    }
    return json({ ok: removed }, removed ? 200 : 401, [cookie('oturum', '', 0), sessionCookie('', 0)])
  }
  return null
}
