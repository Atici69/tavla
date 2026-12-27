/**
 * Yönetim panelindeki canlı izleme için tarayıcı tarafı: ziyaretçinin hangi kaynaktan geldiğini
 * (reklam bağlantısındaki utm_source/utm_campaign, Google/Facebook tıklama kimliği ya da gelinen site)
 * ve sayfada oluşan JavaScript hatalarını sunucuya bildirir.
 *
 * Kişisel bilgi gönderilmez: yalnızca kaynak adı, kampanya adı ve tür. Her tarayıcı her tür için günde bir kez sayılır.
 */
export type Visit = 'ziyaret' | 'oyun'

interface Source { source: string; campaign: string; at: number }

const SOURCE_KEY = 'ue-kaynak'
const KEEP_MS = 30 * 86_400_000

const store = {
  get(key: string): string | null { try { return localStorage.getItem(key) } catch { return null } },
  set(key: string, value: string) { try { localStorage.setItem(key, value) } catch { /* gizli mod */ } },
}

/** Gelinen sitenin adından kısa kaynak adı: google, facebook, instagram, youtube, tiktok, twitter ya da alan adı. */
export function sourceOfReferrer(referrer: string, ownHost: string): string | null {
  let host = ''
  try { host = new URL(referrer).hostname.toLowerCase() } catch { return null }
  if (!host || host === ownHost || host.endsWith(`.${ownHost}`) || ownHost.endsWith(`.${host}`)) return null
  const known: [RegExp, string][] = [
    [/(^|\.)google\./, 'google'], [/(^|\.)(facebook\.com|fb\.com|fb\.me)$/, 'facebook'], [/(^|\.)instagram\.com$/, 'instagram'],
    [/(^|\.)(youtube\.com|youtu\.be)$/, 'youtube'], [/(^|\.)tiktok\.com$/, 'tiktok'], [/(^|\.)(t\.co|twitter\.com|x\.com)$/, 'twitter'],
    [/(^|\.)bing\.com$/, 'bing'], [/(^|\.)yandex\./, 'yandex'], [/(^|\.)whatsapp\.(com|net)$/, 'whatsapp'],
  ]
  for (const [pattern, name] of known) if (pattern.test(host)) return name
  return host.replace(/^www\./, '').slice(0, 30)
}

/** Bu ziyaretin kaynağı. Reklam bağlantısındaki bilgi her zaman öncelikli ve 30 gün hatırlanır. */
export function sourceOf(search: string, referrer: string, ownHost: string, saved: Source | null, now = Date.now()): Source {
  const params = new URLSearchParams(search)
  const utm = params.get('utm_source')
  if (utm) return { source: utm, campaign: params.get('utm_campaign') ?? '', at: now }
  if (params.has('gclid') || params.has('gbraid') || params.has('wbraid')) return { source: 'google-ads', campaign: params.get('utm_campaign') ?? '', at: now }
  if (params.has('fbclid')) return { source: 'facebook', campaign: params.get('utm_campaign') ?? '', at: now }
  if (params.has('ttclid')) return { source: 'tiktok', campaign: '', at: now }
  const fromSite = sourceOfReferrer(referrer, ownHost)
  if (fromSite) return { source: fromSite, campaign: '', at: now }
  if (saved && now - saved.at < KEEP_MS) return saved
  return { source: 'dogrudan', campaign: '', at: now }
}

const istanbulDay = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(new Date())

function send(path: string, body: unknown) {
  try {
    void fetch(path, { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' }, keepalive: true }).catch(() => undefined)
  } catch { /* sayım oyunu asla bozmaz */ }
}

let errorsSent = 0
const IGNORED = /ResizeObserver loop|^Script error\.?$|extension:\/\/|Load failed|NetworkError/i

/** Sayfadaki beklenmeyen hataları (sayfa başına en fazla 5) yönetim paneline bildirir. */
function watchErrors() {
  const report = (message: string) => {
    if (!message || IGNORED.test(message) || errorsSent >= 5) return
    errorsSent += 1
    send('/api/izleme/hata', { page: location.pathname, message: message.slice(0, 300) })
  }
  window.addEventListener('error', (event) => report(event.message || String(event.error ?? '')))
  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason as unknown
    report(reason instanceof Error ? reason.message : typeof reason === 'string' ? reason : '')
  })
}

let started = false

/** Sayfa açılışında bir kez çağrılır: kaynağı belirler, günlük sayımı gönderir, hata dinlemeyi başlatır. */
export function startTracking(kinds: Visit[]) {
  if (started || typeof window === 'undefined') return
  started = true
  try {
    let saved: Source | null = null
    try { saved = JSON.parse(store.get(SOURCE_KEY) ?? 'null') as Source | null } catch { saved = null }
    const current = sourceOf(location.search, document.referrer, location.hostname, saved)
    if (current !== saved) store.set(SOURCE_KEY, JSON.stringify(current))
    const day = istanbulDay()
    for (const kind of kinds) {
      const key = `ue-iz:${kind}:${day}`
      if (store.get(key)) continue
      store.set(key, '1')
      send('/api/izleme/ziyaret', { kind, source: current.source, campaign: current.campaign })
    }
  } catch { /* sayım oyunu asla bozmaz */ }
  watchErrors()
}
