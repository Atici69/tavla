/** Arkadaşlık, bildirim, engelleme ve şikâyet için istemci istekleri (oturum çerezle gider). */
export interface Friend { id: string; name: string; avatar: string; status: 'bekliyor' | 'arkadas'; incoming: boolean; place: string | null }
export interface FriendsData { friends: Friend[]; invite: string; blocked: { id: string; name: string }[] }
export interface Note { id: string; kind: 'arkadas-istegi' | 'arkadas-kabul' | 'masa-daveti' | 'turnuva-mac' | 'turnuva-bitti'; data: Record<string, string>; at: number; seen: boolean }
export const REASONS: [string, string][] = [['kufur', 'Küfür'], ['taciz', 'Taciz'], ['hile', 'Hile'], ['spam', 'Spam'], ['diger', 'Diğer']]

async function call<T>(path: string, body?: object): Promise<{ data?: T; error?: string }> {
  try {
    const r = await fetch(`/api/platform/${path}`, body
      ? { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      : { credentials: 'same-origin' })
    const data = await r.json().catch(() => null)
    if (!r.ok) return { error: (data as { error?: string } | null)?.error ?? 'İstek tamamlanamadı.' }
    return { data: data as T }
  } catch { return { error: 'Bağlantı kurulamadı.' } }
}

export const loadFriends = () => call<FriendsData>('arkadaslar')
export const sendRequest = (id: string) => call<{ status: string }>('arkadaslar/istek', { id })
export const acceptRequest = (id: string) => call<{ status: string }>('arkadaslar/kabul', { id })
export const removeFriend = (id: string) => call<{ ok: true }>('arkadaslar/sil', { id })
export const acceptInviteCode = (code: string) => call<{ friend: string; name: string }>('davet', { code })
export const inviteToTable = (to: string, game: string, code: string) => call<{ ok: true }>('masa-daveti', { to, game, code })
export const loadNotes = () => call<{ list: Note[]; unseen: number }>('bildirimler')
export const markNotesSeen = () => call<{ ok: true }>('bildirimler/goruldu', {})
export const blockPlayer = (id: string) => call<{ ok: true }>('engelle', { id })
export const unblockPlayer = (id: string) => call<{ ok: true }>('engel-kaldir', { id })
export const reportPlayer = (target: string, reason: string, context: string, text: string) => call<{ ok: true }>('sikayet', { target, reason, context, text })
/** Çevrimiçi durum sinyali: sayfa açıkken dakikada bir gönderilir. */
export const ping = (place: 'merkez' | 'okey' | '101' | 'tavla' | 'oyunlar') => call<{ ok: true }>('durum', { place })

/** Masa daveti bağlantısı: davet edilen tıklayınca doğrudan masaya oturur. */
export const tableLink = (game: string, code: string) => (game === 'tavla' ? `/tavla/?oda=${code}` : game === 'okey' || game === '101' ? `/okey/?oyun=${game}&masa=${code}` : `/oyunlar/?oyun=${game}&masa=${code}`)
/** Arkadaşlık davet bağlantısı. */
export const inviteLink = (code: string) => `${location.origin}/?davet=${code}`
