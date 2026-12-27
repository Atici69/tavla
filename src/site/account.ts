/** Google / Facebook hesabı. Girişte bu tarayıcıdaki oyun kayıtları hesaba bağlanır. */
export type Provider = 'google' | 'facebook'
export interface PublicAccount { name: string; avatar: string; provider: Provider; tokens: { okey: string; tavla: string } }
export interface Me { account: PublicAccount | null; providers: Record<Provider, boolean> }

const read = (key: string) => { try { return localStorage.getItem(key) ?? '' } catch { return '' } }
const write = (key: string, value: string) => { try { localStorage.setItem(key, value) } catch { /* gizli sekme */ } }
const drop = (key: string) => { try { localStorage.removeItem(key) } catch { /* gizli sekme */ } }

let cached: Promise<Me> | null = null

/** Hesap bilgisini alır ve oyunların kullandığı anahtarları hesabınkilerle eşitler. */
export function loadMe(): Promise<Me> {
  cached ??= fetch('/api/me', { credentials: 'same-origin' })
    .then((r) => (r.ok ? r.json() as Promise<Me> : { account: null, providers: { google: false, facebook: false } }))
    .catch(() => ({ account: null, providers: { google: false, facebook: false } }))
    .then((me) => {
      if (me.account) {
        write('arena-token', me.account.tokens.okey)
        write('tavla-token', me.account.tokens.tavla)
        for (const key of ['arena-name', 'tavla-name']) {
          const current = read(key)
          if (!current || current === 'Oyuncu') write(key, me.account.name)
        }
      }
      return me
    })
  return cached
}

/** Sayfa en fazla bir saniye hesap bilgisini bekler; ağ yavaşsa oyun yine açılır. */
export const readyForPlay = () => Promise.race([loadMe(), new Promise((resolve) => setTimeout(resolve, 1000))])

export function loginUrl(provider: Provider) {
  const query = new URLSearchParams({ geri: location.pathname + location.search, okey: read('arena-token'), tavla: read('tavla-token') })
  return `/auth/${provider}?${query}`
}

export async function logout() {
  await fetch('/auth/cikis', { method: 'POST', credentials: 'same-origin' }).catch(() => null)
  // Aynı cihazı kullanan bir sonraki kişi senin çiplerinle oynamasın.
  for (const key of ['arena-token', 'tavla-token']) drop(key)
  location.reload()
}

export async function deleteAccount() {
  await fetch('/auth/hesap-sil', { method: 'POST', credentials: 'same-origin' }).catch(() => null)
  for (const key of ['arena-token', 'tavla-token']) drop(key)
  location.reload()
}
