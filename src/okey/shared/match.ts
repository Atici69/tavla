import type { Tile } from '../games/okey/types'
import { canFinishHand, createRound, dealRound } from '../games/okey/engine'
import { createGameState, discardFromHand, drawFromDiscard, drawFromWall, type OkeyGameState } from '../games/okey/turns'
import { playBotTurn, type OkeyBotDifficulty } from '../games/okey/bot'
import * as S from '../games/101/state'
import { chooseBotDiscard101, findBotOpening101 } from '../games/101/bot'
import { evaluateMeld101, findPairs101 } from '../games/101/engine'

export type Kind = 'okey' | '101'
export const SEATS = ['s0', 's1', 's2', 's3']

export type Match = (
  | { kind: 'okey'; game: OkeyGameState; indicator: Tile; okey: Tile }
  | { kind: '101'; game: S.GameState101 }
) & {
  /** Atılan her taşı ilk atan koltuk. Masada her oyuncunun atığı kendi sağında gösterilir. */
  owners?: Record<string, number>
  /** 101: yardımlı masa (varsayılan). Yardımsızda hatalı açış 101 ceza. */
  assisted?: boolean
  /** 101 eşli: 0 ile 2, 1 ile 3 aynı takım; takım puanı iki oyuncunun toplamı. */
  partners?: boolean
}

/** El sonu puanlarını takım puanlarına çevirir (eşli 101). */
export const teamScores = (scores: number[]) => [scores[0] + scores[2], scores[1] + scores[3]]

/** Birkaç el boyunca toplam puan (düşük olan iyidir). */
export interface Totals { hands: number; scores: number[] }
export const addTotals = (totals: Totals | undefined, scores: number[]): Totals => ({
  hands: (totals?.hands ?? 0) + 1,
  scores: [0, 1, 2, 3].map((i) => (totals?.scores[i] ?? 0) + (scores[i] ?? 0)),
})

export type Action =
  | { type: 'drawWall' }
  | { type: 'drawDiscard' }
  | { type: 'returnDiscard' }
  | { type: 'discard'; tileId: string }
  | { type: 'open'; melds: string[][] }
  | { type: 'openPairs'; pairs: string[][] }
  | { type: 'lay'; tileId: string; target: number; meld: number }
  | { type: 'autoLay' }

/** 101 masa kuralları: katlamalı ve yardımlı (sayaç, ipuçları; yardımsızda hatalı açış 101 ceza). */
export interface TableRules { folding?: boolean; assisted?: boolean; partners?: boolean }

/** random: sunucu güvenli rastgele sayı verir (crypto); tarayıcıdaki bilgisayar oyunu Math.random kullanır. */
export function createMatch(kind: Kind, rules: TableRules = {}, random: () => number = Math.random): Match {
  if (kind === '101') return { kind, game: S.createGameState101(SEATS, SEATS[0], random, { folding: rules.folding }), assisted: rules.assisted !== false, partners: Boolean(rules.partners) }
  const round = createRound(random)
  const dealt = dealRound(round, SEATS, SEATS[0])
  return { kind, game: createGameState(dealt.hands, dealt.wall, SEATS[0]), indicator: round.indicator, okey: round.okey }
}

export const turnSeat = (m: Match) => m.game.currentPlayerIndex

/** Yeni atılan taşları, hamleyi yapan koltuğa yazar. */
function track(before: Match, after: Match, actor: number): Match {
  const owners = { ...(before.owners ?? {}) }
  for (const tile of after.game.discard) if (owners[tile.id] === undefined) owners[tile.id] = actor
  return { ...after, owners }
}

/** Yardımsız masada hatalı açış: hamle reddedilir ama ceza işlenmiş maç döner. */
export class PenaltyError extends Error {
  constructor(message: string, readonly match: Match) { super(`Hatalı açış, 101 ceza: ${message}`) }
}

export function apply(m: Match, seat: number, a: Action): Match {
  return track(m, applyRaw(m, seat, a), seat)
}

function applyRaw(m: Match, seat: number, a: Action): Match {
  const id = SEATS[seat]
  if (m.kind === 'okey') {
    if (a.type === 'drawWall') return { ...m, game: drawFromWall(m.game, id) }
    if (a.type === 'drawDiscard') return { ...m, game: drawFromDiscard(m.game, id) }
    if (a.type === 'discard') {
      const rest = m.game.hands[seat].tiles.filter((t) => t.id !== a.tileId)
      return { ...m, game: discardFromHand(m.game, id, a.tileId, canFinishHand(rest, m.okey, m.indicator), m.okey) }
    }
    throw new Error('Bu hamle Klasik Okey’de yok.')
  }
  const g = m.game
  const pick = (ids: string[][]) => ids.map((group) => group.map((tileId) => {
    const tile = g.players[seat].tiles.find((t) => t.id === tileId)
    if (!tile) throw new Error('Taş elinde değil.')
    return tile
  }))
  switch (a.type) {
    case 'drawWall': return { ...m, game: S.draw101FromWall(g, id) }
    case 'drawDiscard': return { ...m, game: S.draw101FromDiscard(g, id) }
    case 'returnDiscard': return { ...m, game: S.return101Discard(g, id) }
    case 'discard': return { ...m, game: S.discard101FromHand(g, id, a.tileId) }
    case 'open': {
      try {
        return { ...m, game: S.open101Melds(g, id, pick(a.melds)) }
      } catch (error) {
        if (m.assisted === false) throw new PenaltyError(error instanceof Error ? error.message : 'Hatalı açış', { ...m, game: S.penalize101(g, id) })
        throw error
      }
    }
    case 'openPairs': return { ...m, game: S.open101Double(g, id, pick(a.pairs)) }
    case 'autoLay': {
      let next = g
      for (let move = findLay(next.players[seat], next.players, next.okey, next.processedMeldTilesThisTurn); move;
        move = findLay(next.players[seat], next.players, next.okey, next.processedMeldTilesThisTurn)) {
        next = S.lay101OnMeld(next, id, move.tileId, SEATS[move.target], move.meld)
      }
      return { ...m, game: next }
    }
    case 'lay': return { ...m, game: S.lay101OnMeld(g, id, a.tileId, SEATS[a.target], a.meld) }
  }
}

/** Elden masadaki bir pere işlenebilecek ilk taşı bulur; son taş atmak için saklanır. */
export function findLay(me: S.Player101, players: S.Player101[], okey: Tile, processed: number) {
  if (!me.opened || me.tiles.length <= 1 || (me.tablePairs.length > 0 && processed >= 2)) return null
  for (const tile of me.tiles) {
    // Gerçek okey oyuncunun elinde kalır; nereye koyacağına kendisi karar verir.
    if (!tile.isFakeJoker && tile.color === okey.color && tile.number === okey.number) continue
    for (let target = 0; target < players.length; target += 1) {
      const meld = players[target].tableMelds.findIndex((tiles) => evaluateMeld101([...tiles, tile], okey, okey).valid)
      if (meld >= 0) return { tileId: tile.id, target, meld }
    }
  }
  return null
}

function bot101(state: S.GameState101, level: OkeyBotDifficulty): S.GameState101 {
  const id = state.playerIds[state.currentPlayerIndex]
  let next = state
  const me = () => next.players[next.currentPlayerIndex]
  if (!next.hasDrawn) {
    next = next.discard.length > 0 && S.canUseDiscard101(next, id) ? S.draw101FromDiscard(next, id) : S.draw101FromWall(next, id)
  }
  const must = () => me().tiles.find((t) => t.id === next.discardDrawnTileId)

  if (!me().opened) {
    const required = next.discardDrawnTileId ?? undefined
    const need = S.required101(next)
    const opening = findBotOpening101(me().tiles, next.okey, next.indicator, need.points, required)
    if (opening && opening.melds.flat().length < me().tiles.length) next = S.open101Melds(next, id, opening.melds)
    else {
      const pairs = findPairs101(me().tiles, next.okey, required)
      if (pairs && pairs.length >= need.pairs) next = S.open101Double(next, id, pairs.slice(0, need.pairs))
    }
  }

  // Yerden alınan taş önce işlenir; sonra yalnızca kendi perlerine.
  let moved = true
  while (moved && me().opened && me().tiles.length > 1) {
    moved = false
    if (me().tablePairs.length > 0 && next.processedMeldTilesThisTurn >= 2) break
    const required = must()
    for (const owner of next.players) {
      if (!required && owner.playerId !== id) continue
      for (let index = 0; index < owner.tableMelds.length && !moved; index += 1) {
        const tile = (required ? [required] : me().tiles).find((t) => evaluateMeld101([...owner.tableMelds[index], t], next.okey, next.indicator).valid)
        if (!tile) continue
        next = S.lay101OnMeld(next, id, tile.id, owner.playerId, index)
        moved = true
      }
      if (moved) break
    }
  }

  // Alınan taş kullanılamadıysa geri bırakıp ortadan çek; bot asla donmaz.
  if (must()) next = S.draw101FromWall(S.return101Discard(next, id), id)
  const tile = chooseBotDiscard101(me().tiles, next.indicator, next.okey, level)!
  return S.discard101FromHand(next, id, tile.id)
}

export function botTurn(m: Match, level: OkeyBotDifficulty = 'medium'): Match {
  if (m.game.finished) return m
  return track(m, botTurnRaw(m, level), turnSeat(m))
}

function botTurnRaw(m: Match, level: OkeyBotDifficulty): Match {
  if (m.kind === '101') return { ...m, game: bot101(m.game, level) }
  const id = SEATS[turnSeat(m)]
  // Botların birbirinin attığı taşı alıp sonsuz döngüye girmesini önler.
  const game = !m.game.hasDrawn && Math.random() < 0.4 ? drawFromWall(m.game, id) : m.game
  return { ...m, game: playBotTurn(game, id, m.okey, m.indicator, level) }
}

export interface View {
  kind: Kind
  seat: number
  turn: number
  hasDrawn: boolean
  finished: boolean
  hand: Tile[]
  counts: number[]
  opened: boolean[]
  melds: { seat: number; index: number; tiles: Tile[] }[]
  pairs: { seat: number; tiles: Tile[] }[]
  discardTop: Tile | null
  /** Her koltuğun önünde duran son atılan taş. */
  thrown: (Tile | null)[]
  /** Eli bitiren taş; masanın ortasında gösterilir. */
  finishTile: Tile | null
  wall: number
  indicator: Tile
  okey: Tile
  canTake: boolean
  mustUse: string | null
  canLay: boolean
  result: { winner: number | null; scores: number[] } | null
  /** 101: açılış barajı ve masa kuralları. */
  rules?: { folding: boolean; assisted: boolean; partners: boolean; needPoints: number; needPairs: number; bestSeat: number | null; best: number }
}

/** Bir oyuncunun görmesine izin verilen bilgiler; rakip elleri asla gönderilmez. */
export function viewFor(m: Match, seat: number): View {
  const mine = turnSeat(m) === seat && !m.game.hasDrawn && !m.game.finished
  const seatOf = (id: string | null) => (id === null ? null : SEATS.indexOf(id))
  const pile = m.game.discard
  const owner = (tile: Tile) => m.owners?.[tile.id] ?? -1
  const winnerId = m.kind === 'okey' ? m.game.result?.winnerId ?? null : m.game.roundResult?.winnerId ?? null
  const winner = m.game.finished ? seatOf(winnerId) : null
  const top = pile[pile.length - 1] ?? null
  const finishTile = winner !== null && top && owner(top) === winner ? top : null
  const thrown = [0, 1, 2, 3].map((s) => [...pile].reverse().find((t) => owner(t) === s && t !== finishTile) ?? null)
  const base = {
    kind: m.kind, seat, turn: turnSeat(m), hasDrawn: m.game.hasDrawn, finished: m.game.finished,
    discardTop: top, thrown, finishTile, wall: m.game.wall.length,
  }
  if (m.kind === 'okey') {
    const r = m.game.result
    return {
      ...base, indicator: m.indicator, okey: m.okey, hand: m.game.hands[seat].tiles,
      counts: m.game.hands.map((h) => h.tiles.length), opened: [false, false, false, false], melds: [], pairs: [],
      canTake: mine && base.discardTop !== null, mustUse: null, canLay: false,
      result: r ? { winner: seatOf(r.winnerId), scores: SEATS.map((id) => r.penalties[id]) } : null,
    }
  }
  const g = m.game
  return {
    ...base, indicator: g.indicator, okey: g.okey, hand: g.players[seat].tiles,
    counts: g.players.map((p) => p.tiles.length), opened: g.players.map((p) => p.opened),
    melds: g.players.flatMap((p, s) => p.tableMelds.map((tiles, index) => ({ seat: s, index, tiles }))),
    pairs: g.players.flatMap((p, s) => p.tablePairs.map((tiles) => ({ seat: s, tiles }))),
    canTake: mine && S.canUseDiscard101(g, SEATS[seat]),
    mustUse: turnSeat(m) === seat ? g.discardDrawnTileId : null,
    canLay: turnSeat(m) === seat && g.hasDrawn && !g.finished && findLay(g.players[seat], g.players, g.okey, g.processedMeldTilesThisTurn) !== null,
    result: g.roundResult ? { winner: seatOf(g.roundResult.winnerId), scores: SEATS.map((id) => g.roundResult!.scores[id]) } : null,
    rules: (() => {
      const need = S.required101(g)
      return { folding: Boolean(g.folding), assisted: m.assisted !== false, partners: Boolean(m.partners), needPoints: need.points, needPairs: need.pairs, bestSeat: need.by ? seatOf(need.by) : null, best: need.best }
    })(),
  }
}
