/** Ana sayfanın yönetim panelinden değiştirilen içeriği. Sunucu ve tarayıcı aynı tanımı kullanır. */
export interface Banner { image: string; title: string; text: string; button: string; link: string }
export interface Shot { image: string; caption: string }
export interface Video { title: string; url: string; poster: string }
export interface SiteContent {
  brand: string
  ticker: string[]
  banners: Banner[]
  shots: Shot[]
  videos: Video[]
}

export const DEFAULT_CONTENT: SiteContent = {
  brand: 'Ultra Oyun',
  ticker: [
    'Okey, 101 ve Tavla tek adreste',
    'Üyelik yok, indirme yok: linki gönder, masaya otur',
    'Arkadaşınla, rastgele rakiple ya da bilgisayara karşı oyna',
    'Gerçek parayla bahis yoktur, çipler oyun içidir',
  ],
  banners: [
    { image: '/media/okey-masa.jpg', title: 'Klasik Okey', text: 'Taşlarını diz, okeyi yakala, eli bitir. Online masa ya da bota karşı.', button: 'Okey oyna', link: '/okey/?oyun=okey' },
    { image: '/media/101-masa.jpg', title: '101 Okey', text: '101 ile aç, perlerini işle, rakiplerini cezaya bırak.', button: '101 oyna', link: '/okey/?oyun=101' },
    { image: '/media/tavla-masa.jpg', title: 'Tavla', text: 'Zar sunucuda atılır, mars ve katlama küpü dahil. Linki gönder, tavlayı aç.', button: 'Tavla oyna', link: '/tavla/' },
  ],
  shots: [
    { image: '/media/okey-masa.jpg', caption: 'Klasik Okey masası' },
    { image: '/media/101-masa.jpg', caption: '101 Okey masası' },
    { image: '/media/tavla-masa.jpg', caption: 'Tavla tahtası' },
    { image: '/media/okey-lobi.jpg', caption: 'Okey lobisi ve çipler' },
    { image: '/media/tavla-lobi.jpg', caption: 'Tavla ana ekranı' },
  ],
  videos: [
    { title: 'Klasik Okey oynanış', url: '/media/okey-oynanis.mp4', poster: '/media/okey-masa.jpg' },
    { title: '101 Okey oynanış', url: '/media/101-oynanis.mp4', poster: '/media/101-masa.jpg' },
    { title: 'Tavla oynanış', url: '/media/tavla-oynanis.mp4', poster: '/media/tavla-masa.jpg' },
  ],
}

const text = (value: unknown, max: number) => String(value ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max)
/** Yalnızca site içi yollar ve https adresleri kabul edilir; javascript: gibi adresler boşaltılır. */
export const safeUrl = (value: unknown) => {
  const url = text(value, 500)
  return url.startsWith('/') && !url.startsWith('//') ? url : /^https:\/\/[^\s"'<>]+$/.test(url) ? url : ''
}
const list = <T,>(value: unknown, max: number, map: (item: Record<string, unknown>) => T) =>
  (Array.isArray(value) ? value : []).slice(0, max).map((item) => map((item ?? {}) as Record<string, unknown>))

/** Panelden gelen içeriği sınırlar ve temizler. */
export function cleanContent(raw: unknown): SiteContent {
  const data = (raw ?? {}) as Record<string, unknown>
  return {
    brand: text(data.brand, 40) || DEFAULT_CONTENT.brand,
    ticker: (Array.isArray(data.ticker) ? data.ticker : []).slice(0, 12).map((line) => text(line, 140)).filter(Boolean),
    banners: list(data.banners, 10, (b) => ({ image: safeUrl(b.image), title: text(b.title, 60), text: text(b.text, 200), button: text(b.button, 30), link: safeUrl(b.link) })),
    shots: list(data.shots, 30, (s) => ({ image: safeUrl(s.image), caption: text(s.caption, 80) })).filter((s) => s.image),
    videos: list(data.videos, 20, (v) => ({ title: text(v.title, 80), url: safeUrl(v.url), poster: safeUrl(v.poster) })).filter((v) => v.url),
  }
}

/** YouTube bağlantısından video kimliğini çıkarır (watch, youtu.be, shorts, embed). */
export function youtubeId(url: string): string | null {
  const match = url.match(/^https:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/)
  return match ? match[1] : null
}
