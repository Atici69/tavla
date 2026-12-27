import { pick, rule, type GameModule, type Level, type Random } from '../core/types'

/**
 * Kızma Birader: 2-4 oyuncu, 4'er piyon, 40 karelik yol ve 4 karelik ev.
 * 6 atınca piyon çıkar ve tekrar zar atılır; rakibin üstüne gelen onu başa gönderir.
 * Piyon konumu: -1 başlangıç evinde, 0-39 yolda (kendi çıkış karesinden sayılır), 40-43 bitiş evinde.
 */
export interface KizmaState {
  players: number
  pawns: number[][]
  turn: number
  dice: number | null
  /** Bütün piyonlar evdeyken 6 için hak (3'e kadar). */
  tries: number
  sixes: number
  result: { winners: number[]; scores: number[]; reason: string } | null
  last: { seat: number; dice: number; pawn: number | null; captured: number | null } | null
}
export type KizmaAction = { t: 'roll' } | { t: 'move'; pawn: number }

export const TRACK = 40
export const HOME = 44
/** Koltukların yoldaki çıkış karesi: 2 kişide karşılıklı. */
export const startOf = (players: number, seat: number) => (players === 2 ? seat * 20 : seat * 10)
export const square = (players: number, seat: number, p: number) => (startOf(players, seat) + p) % TRACK

export function moves(state: KizmaState, seat: number): number[] {
  const dice = state.dice
  if (dice === null || seat !== state.turn) return []
  const mine = state.pawns[seat]
  const out: number[] = []
  mine.forEach((p, i) => {
    let np: number
    if (p === -1) { if (dice !== 6) return; np = 0 }
    else np = p + dice
    if (np >= HOME) return
    if (mine.some((q, j) => j !== i && q === np)) return // kendi piyonunun üstüne gelinmez
    out.push(i)
  })
  return out
}

function nextTurn(state: KizmaState): KizmaState {
  return { ...state, turn: (state.turn + 1) % state.players, dice: null, tries: 0, sixes: 0 }
}

/** Rakibe yakalanma tehlikesi: arkasında 1-6 kare içinde rakip piyon var mı. */
function danger(state: KizmaState, seat: number, p: number): boolean {
  if (p < 0 || p >= TRACK) return false
  const sq = square(state.players, seat, p)
  return state.pawns.some((list, s) => s !== seat && list.some((q) => q >= 0 && q < TRACK && ((sq - square(state.players, s, q) + TRACK) % TRACK) >= 1 && ((sq - square(state.players, s, q) + TRACK) % TRACK) <= 6))
}

export const kizma: GameModule<KizmaState, KizmaAction> = {
  id: 'kizma',
  players: [2, 3, 4],
  create(players) {
    rule(players >= 2 && players <= 4, 'Kızma Birader 2-4 kişiyle oynanır.')
    return { players, pawns: Array.from({ length: players }, () => [-1, -1, -1, -1]), turn: 0, dice: null, tries: 0, sixes: 0, result: null, last: null }
  },
  turn: (s) => (s.result ? -1 : s.turn),
  apply(state, seat, action, random) {
    rule(!state.result, 'Oyun bitti.')
    rule(seat === state.turn, 'Sıra sende değil.')
    if (action.t === 'roll') {
      rule(state.dice === null, 'Önce piyonunu oynat.')
      const dice = 1 + Math.floor(random() * 6)
      const s = { ...state, dice, last: { seat, dice, pawn: null, captured: null } }
      if (moves(s, seat).length) return s
      // Oynanacak hamle yok: piyonların hepsi evdeyse 3 hakkı var, yoksa sıra geçer.
      const allHome = state.pawns[seat].every((p) => p === -1 || p >= TRACK)
      if (allHome && state.tries < 2) return { ...s, dice: null, tries: state.tries + 1 }
      return nextTurn(s)
    }
    rule(state.dice !== null, 'Önce zar at.')
    rule(moves(state, seat).includes(action.pawn), 'Bu piyon oynayamaz.')
    const dice = state.dice!
    const pawns = state.pawns.map((list) => [...list])
    const from = pawns[seat][action.pawn]
    const to = from === -1 ? 0 : from + dice
    pawns[seat][action.pawn] = to
    let captured: number | null = null
    if (to < TRACK) {
      const sq = square(state.players, seat, to)
      pawns.forEach((list, s) => {
        if (s === seat) return
        list.forEach((q, i) => { if (q >= 0 && q < TRACK && square(state.players, s, q) === sq) { list[i] = -1; captured = s } })
      })
    }
    const s: KizmaState = { ...state, pawns, last: { seat, dice, pawn: action.pawn, captured } }
    if (pawns[seat].every((p) => p >= TRACK)) {
      const scores = pawns.map((list) => list.reduce((sum, p) => sum + Math.max(0, p + 1), 0))
      return { ...s, dice: null, result: { winners: [seat], scores, reason: 'Bütün piyonlar evde' } }
    }
    if (dice === 6 && state.sixes < 2) return { ...s, dice: null, sixes: state.sixes + 1 }
    return nextTurn(s)
  },
  view(state) {
    return { ...state, starts: Array.from({ length: state.players }, (_, s) => startOf(state.players, s)), moves: moves(state, state.turn) }
  },
  result: (s) => s.result,
  bot(state, seat, level: Level, random: Random) {
    if (state.dice === null) return { t: 'roll' }
    const options = moves(state, seat)
    if (level === 'kolay') return { t: 'move', pawn: pick(options, random) }
    const dice = state.dice
    const score = (i: number) => {
      const from = state.pawns[seat][i]
      const to = from === -1 ? 0 : from + dice
      let value = to
      if (to < TRACK) {
        const sq = square(state.players, seat, to)
        if (state.pawns.some((list, s) => s !== seat && list.some((q) => q >= 0 && q < TRACK && square(state.players, s, q) === sq))) value += 60
      }
      if (from === -1) value += 35
      if (to >= TRACK) value += 45
      if (level === 'zor') {
        if (danger(state, seat, from)) value += 20
        if (danger(state, seat, to)) value -= 25
      }
      return value
    }
    return { t: 'move', pawn: options.reduce((a, b) => (score(b) > score(a) ? b : a)) }
  },
  parse(raw) {
    const a = raw as Partial<{ t: string; pawn: number }>
    if (a?.t === 'roll') return { t: 'roll' }
    rule(a?.t === 'move' && Number.isInteger(a.pawn) && a.pawn! >= 0 && a.pawn! < 4, 'Geçersiz hamle.')
    return { t: 'move', pawn: a.pawn! }
  },
}
