import { tr, type MessageKey } from './tr'

/**
 * Merkezi dil altyapısı. Şimdilik yalnızca Türkçe var; İngilizce ve Arapça Aşama 7'de aynı anahtarlarla eklenir.
 * Eksik bir anahtar Türkçe metne düşer, böylece yarım çeviri ekranı bozmaz.
 */
export type Locale = 'tr' | 'en' | 'ar'
const DICTIONARIES: Partial<Record<Locale, Partial<Record<MessageKey, string>>>> = { tr }
const RTL: Locale[] = ['ar']

let current: Locale = 'tr'

export function setLocale(locale: Locale) {
  current = DICTIONARIES[locale] ? locale : 'tr'
  if (typeof document !== 'undefined') {
    document.documentElement.lang = current
    // Sayfa yönü değişir; oyun tahtaları kendi CSS'inde sabit yönde kalır (dir="ltr").
    document.documentElement.dir = RTL.includes(current) ? 'rtl' : 'ltr'
  }
}
export const locale = () => current

/** Metni seçili dilde verir; {n} gibi yer tutucular doldurulur. */
export function t(key: MessageKey, vars: Record<string, string | number> = {}): string {
  const text = DICTIONARIES[current]?.[key] ?? tr[key] ?? key
  return text.replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? `{${name}}`))
}

/** Tarih ve sayılar seçili dile göre biçimlenir. */
export const formatDate = (at: number) => new Intl.DateTimeFormat(current, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(at))
export const formatNumber = (n: number) => new Intl.NumberFormat(current).format(n)
