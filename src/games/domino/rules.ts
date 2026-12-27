import { pick, rule, shuffle, type GameModule, type Level, type Random, type Result } from '../core/types'

/** Domino (çekmeli): 28 taş, 2-4 oyuncu, 7'şer taş. Uyan taşı uca koy, oynayamazsan yığından çek, çekemezsen pas. */
export type Tile = [number, number]
export type Side = 'L' | 'R'
export interface Placed { tile: Tile; side: Side; seat: number }
export interface DominoState {
  players: number
  hands: Tile[][]
  boneyard: Tile[]
  line: Placed[]
  ends: [number, number] | null
  turn: number
  passes: number
  /** İlk hamlede oynanması gereken taş (en büyük çift ya da en büyük taş). */
  opening: string | null
  result: Result | null
}
export type DominoAction = { t: 'play'; tile: string; side: Side } | { t: 'draw' } | { t: 'pass' }

export const key = (t: Tile) => `${Math.min(t[0], t[1])}-${Math.max(t[0], t[1])}`
export const pips = (hand: Tile[]) => hand.reduce((sum, t) => sum + t[0] + t[1], 0)

export function fullSet(): Tile[] {
  const out: Tile[] = []
  for (let a = 0; a <= 6; a += 1) for (let b = a; b <= 6; b += 1) out.push([a, b])
  return out
}

/** Elde oynanabilecek taş ve uçlar. */
export function playable(state: DominoState, seat: number): { tile: string; side: Side }[] {
  const hand = state.hands[seat]
  if (state.opening) return hand.some((t) => key(t) === state.opening) ? [{ tile: state.opening, side: 'R' }] : []
  if (!state.ends) return hand.map((t) => ({ tile: key(t), side: 'R' as Side }))
  const [l, r] = state.ends
  const out: { tile: string; side: Side }[] = []
  for (const t of hand) {
    if (t[0] === l || t[1] === l) out.push({ tile: key(t), side: 'L' })
    if ((t[0] === r || t[1] === r) && !(l === r && (t[0] === l || t[1] === l))) out.push({ tile: key(t), side: 'R' })
  }
  return out
}

function openingTile(hands: Tile[][]): { seat: number; tile: string } {
  for (let d = 6; d >= 0; d -= 1) {
    const seat = hands.findIndex((h) => h.some((t) => t[0] === d && t[1] === d))
    if (seat >= 0) return { seat, tile: `${d}-${d}` }
  }
  let best = { seat: 0, tile: '', sum: -1 }
  hands.forEach((h, seat) => h.forEach((t) => { if (t[0] + t[1] > best.sum) best = { seat, tile: key(t), sum: t[0] + t[1] } }))
  return { seat: best.seat, tile: best.tile }
}

function finish(state: DominoState, reason: string): DominoState {
  const totals = state.hands.map(pips)
  const emptied = state.hands.findIndex((h) => h.length === 0)
  let winners: number[]
  if (emptied >= 0) winners = [emptied]
  else {
    const low = Math.min(...totals)
    winners = totals.flatMap((t, i) => (t === low ? [i] : []))
    if (winners.length > 1) winners = []
  }
  // Kazanan, rakiplerin elinde kalan taşların toplamını puan olarak alır.
  const scores = totals.map((_, i) => (winners.includes(i) ? totals.reduce((s, t, j) => (j === i ? s : s + t), 0) : 0))
  return { ...state, result: { winners, scores, reason } }
}

const next = (state: DominoState) => (state.turn + 1) % state.players

export const domino: GameModule<DominoState, DominoAction> = {
  id: 'domino',
  players: [2, 3, 4],
  create(players, random) {
    rule(players >= 2 && players <= 4, 'Domino 2-4 kişiyle oynanır.')
    const tiles = shuffle(fullSet(), random)
    const hands = Array.from({ length: players }, (_, i) => tiles.slice(i * 7, i * 7 + 7))
    const open = openingTile(hands)
    return { players, hands, boneyard: tiles.slice(players * 7), line: [], ends: null, turn: open.seat, passes: 0, opening: open.tile, result: null }
  },
  turn: (s) => (s.result ? -1 : s.turn),
  apply(state, seat, action) {
    rule(!state.result, 'El bitti.')
    rule(seat === state.turn, 'Sıra sende değil.')
    const options = playable(state, seat)
    if (action.t === 'draw') {
      rule(options.length === 0, 'Oynayabileceğin taş varken çekemezsin.')
      rule(state.boneyard.length > 0, 'Yığında taş kalmadı, pas geç.')
      const hands = state.hands.map((h, i) => (i === seat ? [...h, state.boneyard[0]] : h))
      return { ...state, hands, boneyard: state.boneyard.slice(1) }
    }
    if (action.t === 'pass') {
      rule(options.length === 0 && state.boneyard.length === 0, 'Oynayabilir ya da çekebilirken pas geçemezsin.')
      const s = { ...state, passes: state.passes + 1, turn: next(state) }
      return s.passes >= state.players ? finish(s, 'Kapandı') : s
    }
    rule(options.some((o) => o.tile === action.tile && o.side === action.side), 'Bu taş oraya konamaz.')
    const tile = state.hands[seat].find((t) => key(t) === action.tile)!
    const hands = state.hands.map((h, i) => (i === seat ? h.filter((t) => t !== tile) : h))
    let ends: [number, number]
    if (!state.ends) ends = [tile[0], tile[1]]
    else if (action.side === 'L') ends = [tile[0] === state.ends[0] ? tile[1] : tile[0], state.ends[1]]
    else ends = [state.ends[0], tile[0] === state.ends[1] ? tile[1] : tile[0]]
    const s: DominoState = { ...state, hands, ends, line: [...state.line, { tile, side: action.side, seat }], passes: 0, opening: null, turn: next(state) }
    return hands[seat].length === 0 ? finish(s, 'Elini bitirdi') : s
  },
  view(state, seat) {
    return {
      players: state.players, line: state.line, ends: state.ends, turn: state.turn, boneyard: state.boneyard.length,
      counts: state.hands.map((h) => h.length),
      hand: seat === null ? [] : state.hands[seat],
      playable: seat === null || seat !== state.turn ? [] : playable(state, seat),
      // El bitince herkesin taşları açılır.
      hands: state.result ? state.hands : null,
      opening: state.opening, result: state.result,
    }
  },
  result: (s) => s.result,
  bot(state, seat, level: Level, random: Random) {
    const options = playable(state, seat)
    if (!options.length) return state.boneyard.length ? { t: 'draw' } : { t: 'pass' }
    if (level === 'kolay') return { t: 'play', ...pick(options, random) }
    const hand = state.hands[seat]
    const value = (o: { tile: string; side: Side }) => {
      const [a, b] = o.tile.split('-').map(Number)
      if (level === 'orta') return a + b
      // Zor: çok taşı olan sayıyı açık bırakmayı ve büyük taştan kurtulmayı tercih eder.
      const rest = hand.filter((t) => key(t) !== o.tile)
      const end = state.ends ? (o.side === 'L' ? state.ends[0] : state.ends[1]) : a
      const open = a === end ? b : a
      const follow = rest.filter((t) => t[0] === open || t[1] === open).length
      return a + b + follow * 4 + (a === b ? 3 : 0)
    }
    const best = options.reduce((x, y) => (value(y) > value(x) ? y : x))
    return { t: 'play', ...best }
  },
  parse(raw) {
    const a = raw as Partial<{ t: string; tile: string; side: string }>
    if (a?.t === 'draw' || a?.t === 'pass') return { t: a.t }
    rule(a?.t === 'play' && typeof a.tile === 'string' && /^[0-6]-[0-6]$/.test(a.tile) && (a.side === 'L' || a.side === 'R'), 'Geçersiz hamle.')
    return { t: 'play', tile: a.tile!, side: a.side as Side }
  },
}
