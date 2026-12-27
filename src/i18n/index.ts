import { tr, type MessageKey } from './tr'
import { en } from './en'
import { ar } from './ar'

/**
 * Merkezi dil altyapısı: Türkçe, İngilizce, Arapça. Yeni dil = aynı anahtarlarla yeni bir dosya + LOCALES'e bir satır.
 * Seçim tarayıcıda saklanır; ilk girişte tarayıcı dilinden tahmin edilir. Eksik anahtar Türkçeye düşer.
 */
export type Locale = 'tr' | 'en' | 'ar'
export const LOCALES: { id: Locale; name: string }[] = [{ id: 'tr', name: 'Türkçe' }, { id: 'en', name: 'English' }, { id: 'ar', name: 'العربية' }]
const DICTIONARIES: Record<Locale, Partial<Record<MessageKey, string>>> = { tr, en, ar }
const RTL: Locale[] = ['ar']
const STORE = 'dil'

let current: Locale = 'tr'
const isLocale = (value: unknown): value is Locale => typeof value === 'string' && value in DICTIONARIES

export function setLocale(locale: Locale, remember = false) {
  current = isLocale(locale) ? locale : 'tr'
  if (typeof document !== 'undefined') {
    document.documentElement.lang = current
    // Sayfa yönü değişir; oyun tahtaları CSS'te sabit soldan sağa kalır.
    document.documentElement.dir = RTL.includes(current) ? 'rtl' : 'ltr'
  }
  if (remember && typeof localStorage !== 'undefined') { try { localStorage.setItem(STORE, current) } catch { /* gizli sekme */ } }
}
export const locale = () => current
export const isRtl = () => RTL.includes(current)

/** Saklanan seçim, yoksa tarayıcı dili; ikisi de yoksa Türkçe. */
export function detectLocale(saved: string | null, languages: readonly string[]): Locale {
  if (isLocale(saved)) return saved
  for (const lang of languages) { const short = lang.slice(0, 2).toLowerCase(); if (isLocale(short)) return short }
  return 'tr'
}

if (typeof window !== 'undefined') {
  let saved: string | null = null
  try { saved = localStorage.getItem(STORE) } catch { /* gizli sekme */ }
  setLocale(detectLocale(saved, navigator.languages ?? [navigator.language]))
}

/** Metni seçili dilde verir; {n} gibi yer tutucular doldurulur. */
export function t(key: MessageKey, vars: Record<string, string | number> = {}): string {
  const text = DICTIONARIES[current][key] ?? tr[key] ?? key
  return text.replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? `{${name}}`))
}

/** Tarih ve sayılar seçili dile göre biçimlenir (Arapçada da Batı rakamları, oyunlarla tutarlı olsun diye). */
const intlLocale = () => (current === 'ar' ? 'ar-u-nu-latn' : current)
export const formatDate = (at: number) => new Intl.DateTimeFormat(intlLocale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(at))
export const formatNumber = (n: number) => new Intl.NumberFormat(intlLocale()).format(n)
