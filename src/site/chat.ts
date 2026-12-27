/** Masa sohbeti: hazır mesajlar ve basit küfür süzgeci (okey, 101 ve tavla ortak). */

export const QUICK_LINES = [
  'Selam 👋', 'Hadi oyna ⏳', 'Seri oyna 🙏', 'Kolay gelsin', 'Bol şans 🍀', 'Güzel el 👏',
  'Helal olsun 😄', 'Tebrikler 🏆', 'Şanslısın 😅', 'Bir dakika ✋', 'Teşekkürler 🙏', 'Görüşürüz 👋',
] as const

export const QUICK_EMOJI = ['😄', '😂', '😱', '😎', '👏', '🔥', '🤔', '😢'] as const

/** Sohbet balonunun masada görünme süresi. */
export const BUBBLE_MS = 6000

// Kök kelimeler; ek almış hâlleri de yakalanır (ör. "salakça", "aptallar").
const BAD_ROOTS = [
  'amk', 'aq', 'mk', 'orospu', 'oç', 'piç', 'sik', 'sık', 'yarrak', 'yarak', 'göt', 'amcık', 'amına', 'amina',
  'kahpe', 'pezevenk', 'gavat', 'ibne', 'puşt', 'şerefsiz', 'serefsiz', 'siktir', 'sikerim', 'yavşak', 'yavsak',
  'salak', 'aptal', 'gerizekalı', 'gerizekali', 'mal', 'dangalak', 'fuck', 'shit',
]
// Kısa kökler yalnızca tam kelime olarak yakalanır, yoksa "malzeme", "sıkıldım" gibi sözcükler bozulur.
const WHOLE_ONLY = new Set(['aq', 'mk', 'mal', 'sik', 'sık', 'göt', 'oç'])

const fold = (s: string) => s.toLocaleLowerCase('tr').replace(/[^\p{L}\p{N}]/gu, '')

function isBad(word: string): boolean {
  const w = fold(word)
  if (!w) return false
  return BAD_ROOTS.some((root) => (WHOLE_ONLY.has(root) ? w === root : w.startsWith(root)))
}

/** Boşlukları toplar, uzunluğu keser, kaba sözcükleri yıldızlar. Boş kalırsa '' döner. */
export function cleanChat(raw: unknown, max = 200): string {
  const text = String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, max)
  return text.split(' ').map((word) => (isBad(word) ? '*'.repeat(Math.min([...word].length, 6)) : word)).join(' ')
}

/** Her koltuğun son mesajı, BUBBLE_MS içindeyse. */
export function recentBySeat<T extends string | number>(lines: { seat: T; text: string; at?: number }[], now: number): Map<T, string> {
  const out = new Map<T, string>()
  for (const line of lines) {
    if (line.at !== undefined && now - line.at < BUBBLE_MS) out.set(line.seat, line.text)
  }
  return out
}
