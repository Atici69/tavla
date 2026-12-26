export function load(key: string): string {
  try { return localStorage.getItem(key) ?? '' } catch { return '' }
}
export function save(key: string, value: string) {
  try { localStorage.setItem(key, value) } catch { /* private mode */ }
}
let memoryToken = ''
export function playerToken(): string {
  memoryToken ||= load('tavla-token') || Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')
  save('tavla-token', memoryToken)
  return memoryToken
}
export function roomCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  return Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => alphabet[b % alphabet.length]).join('')
}
export function socketUrl(path: string): string {
  return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${path}`
}
