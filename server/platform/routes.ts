import { cleanChat } from '../../src/site/chat'
import { AVATARS, createSession, endSession, guestFor, issueTicket, playerFromSession, profileOf, SESSION_DAYS, updatePlayer, type PlayerRow } from './players'
import { lookupPresence, pingPresence, PLACES, type Place, type PresenceEnv } from './presence'
import {
  acceptFriend, acceptInvite, block, blockedBy, friendsOf, inviteCodeOf, inviteToTable, markSeen, notificationsOf, removeFriend, report, requestFriend, SocialError, unblock,
} from './social'
import { claimQuest, createTournament, joinTournament, league, leaveTournament, levelInfo, listTournaments, questsOf, tournamentGames, viewTournament } from './competition'
import type { Period } from '../../src/site/competition'
import { exportPlayerData, forgetPlayer, type PrivacyEnv } from './privacy'

/** Tavla profilleri: herkese açık kimlikten anahtar bulmak için (yalnızca sunucu içinde). */
interface TavlaProfiles { tokenOfPublicId(id: string): Promise<string | null> }
export interface PlatformEnv extends PresenceEnv { DB?: D1Database; PROFILES?: PrivacyEnv['PROFILES'] }

const PLAYER_ID = /^p_[0-9a-f]{20}$/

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
  return { ...(await profileOf(db, player.id)), ...(await levelInfo(db, player.id)), tokens: { okey: player.okey_token, tavla: player.tavla_token } }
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
  // KVKK: kendi verilerini indirme ve her şeyi silme (misafir oyuncu da yapabilir).
  if (path === 'ben/veriler' && request.method === 'GET') {
    if (!me) return json({ error: 'Önce oyuncu olarak gir.' }, 401)
    return new Response(JSON.stringify(await exportPlayerData(db, me), null, 2), {
      headers: { 'Content-Type': 'application/json', 'Content-Disposition': 'attachment; filename="ultra-oyun-verilerim.json"', 'Cache-Control': 'no-store' },
    })
  }
  if (path === 'ben/sil' && request.method === 'POST') {
    if (!me) return json({ error: 'Önce oyuncu olarak gir.' }, 401)
    if ((await body<{ onay: string }>(request)).onay !== 'SIL') return json({ error: 'Silmek için onay gerekli.' }, 400)
    // Çalışan ortamda env bütün bağlantıları taşır (OKEY_PROFILES dahil); tip burada daraltılmış.
    await forgetPlayer(env as PlatformEnv & PrivacyEnv, me)
    return json({ ok: true }, 200, [sessionCookie('', 0)])
  }
  if (path === 'cikis' && request.method === 'POST') {
    if (raw) await endSession(db, raw)
    return json({ ok: true }, 200, [sessionCookie('', 0)])
  }
  // Herkese açık: lig tabloları ve turnuvalar.
  if (path === 'lig' && request.method === 'GET') {
    const game = url.searchParams.get('oyun') ?? 'hepsi'
    const period = (['gun', 'hafta', 'ay'] as Period[]).find((p) => p === url.searchParams.get('donem')) ?? 'hafta'
    return json({ game, period, rows: await league(db, /^[a-z0-9]{1,10}$/.test(game) ? game : 'hepsi', period) })
  }
  if (path === 'turnuvalar' && request.method === 'GET') {
    const game = url.searchParams.get('oyun') ?? ''
    return json({ games: tournamentGames(), list: await listTournaments(db, tournamentGames().includes(game) ? game : undefined) })
  }
  const tview = path.match(/^turnuva\/(t_[0-9a-f]{16})$/)
  if (tview && request.method === 'GET') {
    try { return json(await viewTournament(db, tview[1])) } catch (error) { if (error instanceof SocialError) return json({ error: error.message }, 404); throw error }
  }
  if (me) {
    try {
      const social = await socialRoutes(path, request, db, env, me)
      if (social) return social
    } catch (error) {
      if (error instanceof SocialError) return json({ error: error.message }, 400)
      throw error
    }
  } else if (SOCIAL_PATHS.some((p) => path.startsWith(p))) return json({ error: 'Önce oyuncu olarak gir.' }, 401)
  // Tavla masasındaki rakibin ortak oyuncu kimliği (herkese açık Tavla kimliğinden). Sohbette engelleme ve şikâyet için.
  const tavlaId = path === 'tavla-oyuncu' && request.method === 'GET' ? url.searchParams.get('id') ?? '' : null
  if (tavlaId !== null) {
    if (!/^[a-z2-9]{10}$/.test(tavlaId) || !env.PROFILES) return json({ error: 'Oyuncu bulunamadı.' }, 404)
    const token = await (env.PROFILES.get(env.PROFILES.idFromName('oyuncular')) as TavlaProfiles).tokenOfPublicId(tavlaId)
    if (!token) return json({ error: 'Oyuncu bulunamadı.' }, 404)
    return json({ id: (await guestFor(db, '', token, 'Oyuncu')).id })
  }
  const other = path.match(/^oyuncu\/(p_[0-9a-f]{20})$/)
  if (other && request.method === 'GET') {
    const view = await profileOf(db, other[1])
    return view ? json(view) : json({ error: 'Oyuncu bulunamadı.' }, 404)
  }
  return json({ error: 'Bilinmeyen istek' }, 404)
}

const SOCIAL_PATHS = ['turnuva', 'gorevler', 'bilet', 'arkadaslar', 'davet', 'masa-daveti', 'bildirimler', 'engel', 'sikayet', 'durum']

async function body<T>(request: Request): Promise<Partial<T>> {
  return request.json<Partial<T>>().catch(() => ({}))
}
const idOf = (value: unknown) => {
  const id = String(value ?? '')
  if (!PLAYER_ID.test(id)) throw new SocialError('Oyuncu bulunamadı.')
  return id
}

/** Arkadaşlık, davet, bildirim, engelleme, şikâyet ve çevrimiçi durum. Hepsi oturum ister. */
async function socialRoutes(path: string, request: Request, db: D1Database, env: PlatformEnv, me: PlayerRow): Promise<Response | null> {
  const post = request.method === 'POST'
  if (path === 'arkadaslar' && request.method === 'GET') {
    const friends = await friendsOf(db, me.id)
    const online = await lookupPresence(env, friends.filter((f) => f.status === 'arkadas').map((f) => f.id))
    return json({
      friends: friends.map((f) => ({ ...f, place: online[f.id] ?? null })),
      invite: await inviteCodeOf(db, me.id),
      blocked: await blockedBy(db, me.id),
    })
  }
  if (path === 'arkadaslar/istek' && post) return json({ status: await requestFriend(db, me.id, idOf((await body<{ id: string }>(request)).id)) })
  if (path === 'arkadaslar/tavla' && post) {
    // Tavla'daki tarayıcı arkadaş listesinden ortak arkadaşlığa: herkese açık Tavla kimliği → oyuncu.
    const publicId = String((await body<{ id: string }>(request)).id ?? '')
    if (!/^[a-z2-9]{10}$/.test(publicId) || !env.PROFILES) throw new SocialError('Oyuncu bulunamadı.')
    const token = await (env.PROFILES.get(env.PROFILES.idFromName('oyuncular')) as TavlaProfiles).tokenOfPublicId(publicId)
    if (!token) throw new SocialError('Bu oyuncu henüz bir el bitirmemiş; ortak listeye eklenemiyor.')
    const other = await guestFor(db, '', token, 'Oyuncu')
    if (other.id === me.id) throw new SocialError('Kendini ekleyemezsin.')
    return json({ status: await requestFriend(db, me.id, other.id) })
  }
  if (path === 'arkadaslar/kabul' && post) return json({ status: await acceptFriend(db, me.id, idOf((await body<{ id: string }>(request)).id)) })
  if (path === 'arkadaslar/sil' && post) { await removeFriend(db, me.id, idOf((await body<{ id: string }>(request)).id)); return json({ ok: true }) }
  if (path === 'davet' && post) return json(await acceptInvite(db, me.id, String((await body<{ code: string }>(request)).code ?? '').toUpperCase()))
  if (path === 'masa-daveti' && post) {
    const b = await body<{ to: string; game: string; code: string }>(request)
    await inviteToTable(db, me.id, idOf(b.to), String(b.game ?? ''), String(b.code ?? '').toUpperCase())
    return json({ ok: true })
  }
  if (path === 'bildirimler' && request.method === 'GET') {
    const list = await notificationsOf(db, me.id)
    return json({ list, unseen: list.filter((n) => !n.seen).length })
  }
  if (path === 'bildirimler/goruldu' && post) { await markSeen(db, me.id); return json({ ok: true }) }
  if (path === 'engelle' && post) { await block(db, me.id, idOf((await body<{ id: string }>(request)).id)); return json({ ok: true }) }
  if (path === 'engel-kaldir' && post) { await unblock(db, me.id, idOf((await body<{ id: string }>(request)).id)); return json({ ok: true }) }
  if (path === 'sikayet' && post) {
    const b = await body<{ target: string; reason: string; context: string; text: string }>(request)
    await report(db, me.id, idOf(b.target), String(b.reason ?? ''), String(b.context ?? ''), String(b.text ?? ''))
    return json({ ok: true })
  }
  if (path === 'bilet' && post) return json({ bilet: await issueTicket(db, me.id) })
  if (path === 'turnuvalar' && post) {
    const b = await body<{ game: string; size: number; name: string }>(request)
    return json({ id: await createTournament(db, me, String(b.game ?? ''), Number(b.size), b.name) })
  }
  const tact = path.match(/^turnuva\/(t_[0-9a-f]{16})\/(katil|ayril)$/)
  if (tact && post) {
    if (tact[2] === 'katil') await joinTournament(db, me, tact[1])
    else await leaveTournament(db, me.id, tact[1])
    return json(await viewTournament(db, tact[1]))
  }
  if (path === 'gorevler' && request.method === 'GET') return json({ quests: await questsOf(db, me.id), ...(await levelInfo(db, me.id)) })
  if (path === 'gorevler/al' && post) {
    const info = await claimQuest(db, me.id, String((await body<{ id: string }>(request)).id ?? ''))
    return json({ quests: await questsOf(db, me.id), ...info })
  }
  if (path === 'durum' && post) {
    const place = String((await body<{ place: string }>(request)).place ?? 'merkez')
    await pingPresence(env, me.id, ((PLACES as readonly string[]).includes(place) ? place : 'merkez') as Place)
    return json({ ok: true })
  }
  return null
}
