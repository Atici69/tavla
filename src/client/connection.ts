/** Yeniden bağlanma bekleme süresi: 0,5 sn'den başlar, 8 sn'ye kadar artar, biraz rastgelelik eklenir. */
export function retryDelay(attempt: number, random: () => number = Math.random): number {
  const base = Math.min(8000, 500 * 2 ** Math.max(0, attempt))
  return Math.round(base * (0.8 + random() * 0.4))
}

export const PING_EVERY_MS = 20_000
export const PONG_WAIT_MS = 8_000
