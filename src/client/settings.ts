import { useEffect, useState } from 'react'
import { load, save } from './storage'

export type BoardTheme = 'klasik' | 'ceviz' | 'gece'
export type DiceStyle = 'fildisi' | 'kirmizi' | 'altin'

export interface Settings {
  sound: boolean
  motion: boolean
  board: BoardTheme
  dice: DiceStyle
}

export const DEFAULT_SETTINGS: Settings = { sound: true, motion: true, board: 'klasik', dice: 'fildisi' }

export const BOARD_THEMES: { id: BoardTheme; name: string }[] = [
  { id: 'klasik', name: 'Klasik çuha' },
  { id: 'ceviz', name: 'Ceviz' },
  { id: 'gece', name: 'Gece' },
]
export const DICE_STYLES: { id: DiceStyle; name: string }[] = [
  { id: 'fildisi', name: 'Fildişi' },
  { id: 'kirmizi', name: 'Kırmızı' },
  { id: 'altin', name: 'Altın' },
]

const KEY = 'tavla-ayar'

export function readSettings(): Settings {
  try {
    const saved = JSON.parse(load(KEY) || '{}') as Partial<Settings>
    const board = BOARD_THEMES.some((t) => t.id === saved.board) ? saved.board! : DEFAULT_SETTINGS.board
    const dice = DICE_STYLES.some((d) => d.id === saved.dice) ? saved.dice! : DEFAULT_SETTINGS.dice
    const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
    return {
      sound: typeof saved.sound === 'boolean' ? saved.sound : DEFAULT_SETTINGS.sound,
      motion: typeof saved.motion === 'boolean' ? saved.motion : !reduced,
      board,
      dice,
    }
  } catch {
    return DEFAULT_SETTINGS
  }
}

type Listener = (s: Settings) => void
const listeners = new Set<Listener>()
let current: Settings | null = null

export function getSettings(): Settings {
  current ??= readSettings()
  return current
}

export function updateSettings(change: Partial<Settings>) {
  current = { ...getSettings(), ...change }
  save(KEY, JSON.stringify(current))
  for (const listener of listeners) listener(current)
}

/** Ayarlar (ses, animasyon, tahta ve zar teması) bütün ekranlarda aynı anda güncellenir. */
export function useSettings(): Settings {
  const [value, setValue] = useState(getSettings)
  useEffect(() => {
    listeners.add(setValue)
    return () => { listeners.delete(setValue) }
  }, [])
  return value
}

/** Kök öğeye eklenen tema sınıfları. */
export const themeClasses = (s: Settings) => `tema-${s.board} zar-${s.dice}${s.motion ? '' : ' hareketsiz'}`
