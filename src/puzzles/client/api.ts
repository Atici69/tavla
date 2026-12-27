import { joinPlatform } from '../../site/platform'

export interface Today { day: string; sudoku: Record<'kolay' | 'orta' | 'zor', number[]>; streak: { sudoku: number; kelime: number; done: string[] } | null }

const post = async <T,>(path: string, body: unknown): Promise<T> => {
  const r = await fetch(`/api/bulmaca/${path}`, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const data = await r.json().catch(() => ({})) as T & { error?: string }
  if (!r.ok) throw new Error(data.error ?? 'Bağlantı sorunu, tekrar dene.')
  return data
}

export async function loadToday(): Promise<Today> {
  await joinPlatform().catch(() => undefined)
  const r = await fetch('/api/bulmaca/gun', { credentials: 'same-origin' })
  if (!r.ok) throw new Error('Günün bulmacası yüklenemedi.')
  return r.json() as Promise<Today>
}
export const sendSudoku = (level: string, answer: number[], seconds: number) => post<{ streak: number }>('sudoku', { level, answer, seconds })
export const scoreGuess = (guess: string) => post<{ score: number[] }>('kelime/tahmin', { guess })
export const finishWord = (guesses: string[]) => post<{ won: boolean; answer: string; streak: number }>('kelime/bitir', { guesses })
