import { rule, type GameModule, type Level, type Random, type Result } from '../core/types'
import { BOARD, FIRSAT, GROUPS, PASS_START, RENT_FACTOR, START_CASH, SURPRIZ, ULASIM_RENT, type Card } from './board'

/**
 * Emlak Ustası: zarla ilerle, arsa al, bölgeyi tamamlayınca ev ve otel dik, kira topla.
 * Oyun, tek oyuncu kalınca ya da tur sınırında (oyuncu başına 30 tur) en zengin oyuncunun kazanmasıyla biter.
 */
export type Phase = 'zar' | 'satinal' | 'yonet'
export interface EmlakState {
  players: number
  cash: number[]
  pos: number[]
  out: boolean[]
  owner: (number | null)[]
  houses: number[]
  turn: number
  phase: Phase
  dice: [number, number] | null
  doubles: number
  /** Festival kumbarası: vergi ve cezalar birikir, Festival karesine gelen alır. */
  pot: number
  turns: number
  log: string[]
  card: string | null
  result: Result | null
}
export type EmlakAction = { t: 'roll' } | { t: 'buy' } | { t: 'skip' } | { t: 'build'; square: number } | { t: 'sell'; square: number } | { t: 'end' }

export const TURN_LIMIT = 30
const name = (seat: number) => `Oyuncu ${seat + 1}`

const groupSquares = (group: number) => BOARD.flatMap((sq, i) => (sq.group === group ? [i] : []))
export const ownsGroup = (s: EmlakState, seat: number, group: number) => groupSquares(group).every((i) => s.owner[i] === seat)

export function rentOf(s: EmlakState, square: number, diceTotal: number): number {
  void diceTotal
  const sq = BOARD[square]
  const owner = s.owner[square]
  if (owner === null) return 0
  if (sq.kind === 'ulasim') return ULASIM_RENT[BOARD.filter((b, i) => b.kind === 'ulasim' && s.owner[i] === owner).length]
  const base = sq.rent!
  const h = s.houses[square]
  if (h === 0 && ownsGroup(s, owner, sq.group!)) return base * 2
  return base * RENT_FACTOR[h]
}

export function worth(s: EmlakState, seat: number): number {
  return s.cash[seat] + BOARD.reduce((sum, sq, i) => (s.owner[i] === seat ? sum + (sq.price ?? 0) + s.houses[i] * (sq.house ?? 0) : sum), 0)
}

/** Ev dikilebilecek kareler: bölgenin tamamı sende, evler dengeli (fark en fazla 1), para yetiyor. */
export function buildable(s: EmlakState, seat: number): number[] {
  return BOARD.flatMap((sq, i) => {
    if (sq.kind !== 'arsa' || s.owner[i] !== seat || s.houses[i] >= 5 || !ownsGroup(s, seat, sq.group!)) return []
    const min = Math.min(...groupSquares(sq.group!).map((j) => s.houses[j]))
    return s.houses[i] === min && s.cash[seat] >= sq.house! ? [i] : []
  })
}
export function sellable(s: EmlakState, seat: number): number[] {
  return BOARD.flatMap((sq, i) => {
    if (sq.kind !== 'arsa' || s.owner[i] !== seat || s.houses[i] === 0) return []
    const max = Math.max(...groupSquares(sq.group!).map((j) => s.houses[j]))
    return s.houses[i] === max ? [i] : []
  })
}

const alive = (s: EmlakState) => s.out.flatMap((o, i) => (o ? [] : [i]))
const note = (s: EmlakState, text: string): EmlakState => ({ ...s, log: [...s.log, text].slice(-10) })

function endGame(s: EmlakState, reason: string): EmlakState {
  const scores = s.cash.map((_, i) => (s.out[i] ? 0 : worth(s, i)))
  const best = Math.max(...scores)
  return { ...s, result: { winners: scores.flatMap((v, i) => (v === best && !s.out[i] ? [i] : [])), scores, reason } }
}

/**
 * Borcu öder: para yetmezse önce evler (yarı fiyatına), sonra arsalar (yarı fiyatına) bankaya satılır.
 * Yine yetmezse oyuncu iflas eder; arsaları bankaya döner, kalan parası alacaklıya gider.
 */
function pay(s: EmlakState, seat: number, amount: number, to: number | 'pot' | 'bank'): EmlakState {
  let next: EmlakState = { ...s, cash: [...s.cash], owner: [...s.owner], houses: [...s.houses] }
  while (next.cash[seat] < amount) {
    const house = sellable(next, seat).at(-1)
    if (house !== undefined) { next.houses[house] -= 1; next.cash[seat] += BOARD[house].house! / 2; continue }
    const land = BOARD.findIndex((sq, i) => next.owner[i] === seat && next.houses[i] === 0 && sq.price)
    if (land >= 0) { next.owner[land] = null; next.cash[seat] += BOARD[land].price! / 2; continue }
    break
  }
  const paid = Math.min(amount, next.cash[seat])
  next.cash[seat] -= paid
  if (to === 'pot') next.pot += paid
  else if (to !== 'bank') next.cash[to] += paid
  if (paid < amount) {
    next.out = next.out.map((o, i) => o || i === seat)
    next = note(next, `${name(seat)} iflas etti.`)
    if (alive(next).length <= 1) return endGame(next, 'Rakipler iflas etti')
  }
  return next
}

function move(s: EmlakState, seat: number, to: number, passStart: boolean): EmlakState {
  const pos = [...s.pos]
  pos[seat] = to
  let next: EmlakState = { ...s, pos }
  if (passStart) next = note({ ...next, cash: next.cash.map((c, i) => (i === seat ? c + PASS_START : c)) }, `${name(seat)} Başlangıç'tan geçti, ${PASS_START} altın aldı.`)
  return next
}

function applyCard(s: EmlakState, seat: number, card: Card, diceTotal: number): EmlakState {
  let next = note({ ...s, card: card.text }, `${name(seat)}: ${card.text}`)
  const e = card.effect
  if (e.kind === 'para') return e.amount >= 0 ? { ...next, cash: next.cash.map((c, i) => (i === seat ? c + e.amount : c)) } : pay(next, seat, -e.amount, 'pot')
  if (e.kind === 'herkesten') {
    for (const other of alive(next)) if (other !== seat && !next.result) next = pay(next, other, e.amount, seat)
    return next
  }
  if (e.kind === 'bakim') {
    const cost = BOARD.reduce((sum, _, i) => (next.owner[i] === seat ? sum + (next.houses[i] === 5 ? e.hotel : next.houses[i] * e.house) : sum), 0)
    return cost ? pay(next, seat, cost, 'pot') : next
  }
  const from = next.pos[seat]
  let to = from
  if (e.kind === 'git') to = e.square
  if (e.kind === 'geri') to = (from - e.steps + 40) % 40
  if (e.kind === 'ulasim') { to = from; do { to = (to + 1) % 40 } while (BOARD[to].kind !== 'ulasim') }
  next = move(next, seat, to, e.kind !== 'geri' && to < from)
  return land(next, seat, diceTotal, false)
}

/** Kareye gelince olanlar: kira, vergi, kart, festival, satın alma sırası. */
function land(s: EmlakState, seat: number, diceTotal: number, allowCard = true): EmlakState {
  const at = s.pos[seat]
  const sq = BOARD[at]
  let next = s
  if (sq.kind === 'arsa' || sq.kind === 'ulasim') {
    const owner = next.owner[at]
    if (owner === null) return { ...next, phase: next.cash[seat] >= sq.price! ? 'satinal' : 'yonet' }
    if (owner !== seat) {
      const rent = rentOf(next, at, diceTotal)
      next = note(pay(next, seat, rent, owner), `${name(seat)}, ${sq.name} için ${name(owner)} oyuncusuna ${rent} altın kira ödedi.`)
    }
  } else if (sq.kind === 'vergi' || sq.kind === 'trafik') {
    next = note(pay(next, seat, sq.tax!, 'pot'), `${name(seat)} ${sq.name}: ${sq.tax} altın.`)
  } else if (sq.kind === 'festival' && next.pot > 0) {
    next = note({ ...next, cash: next.cash.map((c, i) => (i === seat ? c + next.pot : c)), pot: 0 }, `${name(seat)} Festival kumbarasından ${next.pot} altın aldı.`)
  } else if ((sq.kind === 'firsat' || sq.kind === 'surpriz') && allowCard) {
    return applyCard(next, seat, pickCard(sq.kind, diceTotal), diceTotal)
  }
  return next.result ? next : { ...next, phase: 'yonet' }
}

/** Kart, zarın toplamıyla ve rastgele seçilir (sunucuda). */
let cardRandom: Random = Math.random
function pickCard(kind: 'firsat' | 'surpriz', _dice: number): Card {
  const deck = kind === 'firsat' ? FIRSAT : SURPRIZ
  return deck[Math.floor(cardRandom() * deck.length)]
}

function nextTurn(s: EmlakState): EmlakState {
  const living = alive(s)
  if (living.length <= 1) return endGame(s, 'Rakipler iflas etti')
  let turn = s.turn
  do { turn = (turn + 1) % s.players } while (s.out[turn])
  const turns = s.turns + 1
  const next: EmlakState = { ...s, turn, phase: 'zar', dice: null, doubles: 0, turns, card: null }
  return turns >= s.players * TURN_LIMIT ? endGame(next, 'Tur sınırı doldu') : next
}

export const emlak: GameModule<EmlakState, EmlakAction> = {
  id: 'emlak',
  players: [2, 3, 4],
  create(players) {
    rule(players >= 2 && players <= 4, 'Emlak Ustası 2-4 kişiyle oynanır.')
    return {
      players, cash: Array(players).fill(START_CASH), pos: Array(players).fill(0), out: Array(players).fill(false),
      owner: BOARD.map(() => null), houses: BOARD.map(() => 0), turn: 0, phase: 'zar', dice: null, doubles: 0, pot: 0, turns: 0, log: [], card: null, result: null,
    }
  },
  turn: (s) => (s.result ? -1 : s.turn),
  apply(state, seat, action, random) {
    rule(!state.result, 'Oyun bitti.')
    rule(seat === state.turn, 'Sıra sende değil.')
    if (action.t === 'roll') {
      rule(state.phase === 'zar', 'Şu an zar atamazsın.')
      const dice: [number, number] = [1 + Math.floor(random() * 6), 1 + Math.floor(random() * 6)]
      const total = dice[0] + dice[1]
      const from = state.pos[seat]
      const to = (from + total) % 40
      cardRandom = random
      let next = move({ ...state, dice, card: null, doubles: dice[0] === dice[1] ? state.doubles + 1 : 0 }, seat, to, to < from)
      next = note(next, `${name(seat)} ${dice[0]} ve ${dice[1]} attı, ${BOARD[to].name} karesine geldi.`)
      return land(next, seat, total)
    }
    if (action.t === 'buy' || action.t === 'skip') {
      rule(state.phase === 'satinal', 'Satın alınacak bir yer yok.')
      if (action.t === 'skip') return { ...state, phase: 'yonet' }
      const at = state.pos[seat]
      const sq = BOARD[at]
      rule(state.cash[seat] >= sq.price!, 'Paran yetmiyor.')
      return note({ ...state, phase: 'yonet', cash: state.cash.map((c, i) => (i === seat ? c - sq.price! : c)), owner: state.owner.map((o, i) => (i === at ? seat : o)) }, `${name(seat)} ${sq.name} aldı.`)
    }
    if (action.t === 'build') {
      rule(state.phase === 'yonet' || state.phase === 'zar', 'Şu an ev dikemezsin.')
      rule(buildable(state, seat).includes(action.square), 'Buraya ev dikilemez.')
      const sq = BOARD[action.square]
      return note({ ...state, cash: state.cash.map((c, i) => (i === seat ? c - sq.house! : c)), houses: state.houses.map((h, i) => (i === action.square ? h + 1 : h)) },
        `${name(seat)} ${sq.name} için ${state.houses[action.square] === 4 ? 'otel' : 'ev'} dikti.`)
    }
    if (action.t === 'sell') {
      rule(sellable(state, seat).includes(action.square), 'Burada satılacak ev yok.')
      const sq = BOARD[action.square]
      return { ...state, cash: state.cash.map((c, i) => (i === seat ? c + sq.house! / 2 : c)), houses: state.houses.map((h, i) => (i === action.square ? h - 1 : h)) }
    }
    rule(state.phase === 'yonet', 'Önce zar at ve kararını ver.')
    // Çift atan bir kez daha atar (en fazla 2 tekrar).
    if (state.dice && state.dice[0] === state.dice[1] && state.doubles < 3 && !state.out[seat]) return { ...state, phase: 'zar', dice: null }
    return nextTurn(state)
  },
  view(state, seat) {
    return { ...state, buildable: seat === null || seat !== state.turn ? [] : buildable(state, seat), sellable: seat === null ? [] : sellable(state, seat), worth: state.cash.map((_, i) => worth(state, i)) }
  },
  result: (s) => s.result,
  bot(state, seat, level: Level, random: Random) {
    if (state.phase === 'zar') return { t: 'roll' }
    if (state.phase === 'satinal') {
      const sq = BOARD[state.pos[seat]]
      if (level === 'kolay') return random() < 0.6 ? { t: 'buy' } : { t: 'skip' }
      const reserve = level === 'zor' ? 150 : 250
      // Zor bot, bölgesini tamamlayacak ya da rakibin tamamlamasını engelleyecek arsayı rezervine bakmadan alır.
      const group = sq.group
      const strategic = level === 'zor' && group !== undefined && BOARD.some((b, i) => b.group === group && state.owner[i] !== null)
      return state.cash[seat] - sq.price! >= (strategic ? 0 : reserve) ? { t: 'buy' } : { t: 'skip' }
    }
    if (level !== 'kolay') {
      const options = buildable(state, seat)
      const reserve = level === 'zor' ? 200 : 350
      const target = options.find((i) => state.cash[seat] - BOARD[i].house! >= reserve)
      if (target !== undefined) return { t: 'build', square: target }
    }
    return { t: 'end' }
  },
  parse(raw) {
    const a = raw as Partial<{ t: string; square: number }>
    if (a?.t === 'roll' || a?.t === 'buy' || a?.t === 'skip' || a?.t === 'end') return { t: a.t }
    rule((a?.t === 'build' || a?.t === 'sell') && Number.isInteger(a.square) && a.square! >= 0 && a.square! < 40, 'Geçersiz hamle.')
    return { t: a!.t as 'build' | 'sell', square: a!.square! }
  },
}

export { BOARD, GROUPS }
