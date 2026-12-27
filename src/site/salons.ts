/** Sabit salonlar ve masalar. Her masanın kodu sabittir; boş masaya oturan masayı açar. */
export type SalonGame = 'okey' | '101' | 'tavla'

export interface Salon { id: string; game: SalonGame; name: string; note: string; stake: number; tables: string[] }

export interface TableInfo {
  game: SalonGame
  code: string
  /** Masadaki gerçek oyuncuların adları (boş koltuklar sayılmaz). */
  players: string[]
  seats: number
  playing: boolean
  at: number
}

export const TABLES_PER_SALON = 8
const DIGITS = '23456789'

/** Okey kodları [A-Z0-9]{6}, Tavla kodları [A-Z2-9]{6} biçimindedir; ikisine de uyan kodlar üretilir. */
const codes = (prefix: string) => Array.from({ length: TABLES_PER_SALON }, (_, i) => `${prefix}${DIGITS[Math.floor(i / 8)]}${DIGITS[i % 8]}`)

export const SALONS: Salon[] = [
  { id: 'okey-acemi', game: 'okey', name: 'Acemi Salonu', note: 'Yeni başlayanlar için', stake: 100, tables: codes('OKAC') },
  { id: 'okey-orta', game: 'okey', name: 'Kahvehane', note: 'Orta seviye masalar', stake: 500, tables: codes('OKKH') },
  { id: 'okey-usta', game: 'okey', name: 'Ustalar Salonu', note: 'Yüksek bahisli masalar', stake: 2500, tables: codes('OKUS') },
  { id: '101-acemi', game: '101', name: 'Acemi Salonu', note: 'Yeni başlayanlar için', stake: 100, tables: codes('YBAC') },
  { id: '101-orta', game: '101', name: 'Kahvehane', note: 'Orta seviye masalar', stake: 500, tables: codes('YBKH') },
  { id: '101-usta', game: '101', name: 'Ustalar Salonu', note: 'Yüksek bahisli masalar', stake: 2500, tables: codes('YBUS') },
  { id: 'tavla-caylak', game: 'tavla', name: 'Çaylak Masaları', note: 'Rahat oyun', stake: 0, tables: codes('TVCY') },
  { id: 'tavla-kahve', game: 'tavla', name: 'Kahvehane', note: 'Klasik tavla', stake: 0, tables: codes('TVKH') },
  { id: 'tavla-usta', game: 'tavla', name: 'Ustalar Masası', note: 'Puanı yüksek oyuncular', stake: 0, tables: codes('TVUS') },
]

export const seatsOf = (game: SalonGame) => (game === 'tavla' ? 2 : 4)
export const salonsFor = (game: SalonGame) => SALONS.filter((s) => s.game === game)
export const salonOfTable = (game: SalonGame, code: string) => SALONS.find((s) => s.game === game && s.tables.includes(code)) ?? null

/** Sunucudan gelen masa bilgisini salon listesine yerleştirir; bilgisi olmayan masa boş sayılır. */
export function salonView(salon: Salon, known: TableInfo[]) {
  const byCode = new Map(known.filter((t) => t.game === salon.game).map((t) => [t.code, t]))
  const tables = salon.tables.map((code) => byCode.get(code) ?? { game: salon.game, code, players: [], seats: seatsOf(salon.game), playing: false, at: 0 })
  const players = tables.reduce((sum, t) => sum + t.players.length, 0)
  return { salon, tables, players }
}

/** Sunucuya gelen raporu sınırlar. */
export function cleanReport(raw: unknown): TableInfo | null {
  const data = (raw ?? {}) as Record<string, unknown>
  const game = data.game
  if (game !== 'okey' && game !== '101' && game !== 'tavla') return null
  const code = String(data.code ?? '')
  if (!/^[A-Z0-9]{6}$/.test(code)) return null
  const players = (Array.isArray(data.players) ? data.players : []).slice(0, 4).map((n) => String(n ?? '').replace(/\s+/g, ' ').trim().slice(0, 20) || 'Oyuncu')
  return { game, code, players, seats: seatsOf(game), playing: Boolean(data.playing), at: Date.now() }
}

/**
 * "Hemen oyna": çipin yettiği en yüksek salonda, içinde oyuncu olan ama boş koltuğu kalan masa;
 * yoksa aynı salondaki ilk boş masa.
 */
export function quickPick(views: ReturnType<typeof salonView>[], chips: number): { code: string; salon: Salon } | null {
  const affordable = views.filter((v) => v.salon.stake <= chips)
  const order = [...(affordable.length ? affordable : views.slice(0, 1))].sort((a, b) => a.salon.stake - b.salon.stake)
  for (const v of order) {
    const waiting = v.tables.find((t) => t.players.length > 0 && t.players.length < t.seats)
    if (waiting) return { code: waiting.code, salon: v.salon }
  }
  const first = order[0]
  const empty = first?.tables.find((t) => t.players.length === 0)
  return empty ? { code: empty.code, salon: first.salon } : null
}
