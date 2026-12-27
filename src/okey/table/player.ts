const memory: Record<string, string> = {}
const read = (key: string) => { try { return localStorage.getItem(key) ?? memory[key] } catch { return memory[key] } }
const write = (key: string, value: string) => { memory[key] = value; try { localStorage.setItem(key, value) } catch { /* gizli sekme */ } }

export function playerToken(): string {
  let token = read('arena-token')
  if (!token) { token = crypto.randomUUID(); write('arena-token', token) }
  return token
}
export const playerName = () => read('arena-name') ?? 'Oyuncu'
export const setPlayerName = (name: string) => write('arena-name', name)
export const tableCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (n) => 'ABCDEFGHJKLMNPRSTUVYZ23456789'[n % 29]).join('')
