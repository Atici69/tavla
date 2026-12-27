import type { Tile, TileColor } from '../games/okey/types'
import { evaluateMeld101, findPairs101 } from '../games/101/engine'

const COLORS: TileColor[] = ['red', 'blue', 'black', 'yellow']
const isOkey = (t: Tile, okey: Tile) => !t.isFakeJoker && t.color === okey.color && t.number === okey.number
const face = (t: Tile, okey: Tile) => (t.isFakeJoker ? okey : t)

function sortRest(tiles: Tile[], okey: Tile): Tile[] {
  const rank = (t: Tile) => (isOkey(t, okey) ? 999 : COLORS.indexOf(face(t, okey).color) * 20 + face(t, okey).number)
  return [...tiles].sort((a, b) => rank(a) - rank(b))
}

/** Eldeki taşlardan en çok taşı kapsayan seri/grup dizilimi. */
export function arrangeSeries(hand: Tile[], okey: Tile, allowWrap: boolean, byPoints = false): { groups: Tile[][]; rest: Tile[] } {
  const wild = hand.filter((t) => isOkey(t, okey))
  const natural = hand.filter((t) => !isOkey(t, okey))
  const candidates: Tile[][] = []
  const options = (color: TileColor, number: number) =>
    natural.filter((t) => face(t, okey).color === color && face(t, okey).number === number)
  // Her yüz için tek bir kopya seçilir; kullanılmış kopya aramada elenir.
  const extend = (slots: Tile[][], at: number, chosen: Tile[], jokers: number) => {
    if (at === slots.length) { if (chosen.length - jokers >= 2) candidates.push(chosen); return }
    for (const t of slots[at]) extend(slots, at + 1, [...chosen, t], jokers)
    if (jokers < wild.length && slots[at].length === 0) extend(slots, at + 1, [...chosen, wild[jokers]], jokers + 1)
  }
  for (const color of COLORS) {
    for (let start = 1; start <= 11; start += 1) {
      for (let end = start + 2; end <= Math.min(13, start + 6); end += 1) {
        extend(Array.from({ length: end - start + 1 }, (_, i) => options(color, start + i)), 0, [], 0)
      }
    }
    if (allowWrap) extend([options(color, 12), options(color, 13), options(color, 1)], 0, [], 0)
  }
  for (let number = 1; number <= 13; number += 1) {
    const present = COLORS.map((c) => options(c, number)).filter((list) => list.length > 0)
    for (let mask = 1; mask < 1 << present.length; mask += 1) {
      const slots = present.filter((_, i) => mask & (1 << i))
      const missing = Math.min(wild.length, Math.max(0, 3 - slots.length))
      if (slots.length + missing >= 3) extend([...slots, ...Array<Tile[]>(missing).fill([])], 0, [], 0)
    }
  }
  const score = (meld: Tile[]) => meld.length * (byPoints ? 1 : 100) + (byPoints ? 10 : 1) * meld.reduce((sum, t) => sum + (isOkey(t, okey) ? 0 : face(t, okey).number), 0)
  candidates.sort((a, b) => score(b) - score(a))

  let best: Tile[][] = []
  let bestScore = 0
  let nodes = 0
  const used = new Set<string>()
  const chosen: Tile[][] = []
  const search = (from: number, total: number) => {
    nodes += 1
    if (total > bestScore) { bestScore = total; best = [...chosen] }
    for (let i = from; i < candidates.length && nodes < 30000; i += 1) {
      const meld = candidates[i]
      if (meld.some((t) => used.has(t.id))) continue
      meld.forEach((t) => used.add(t.id))
      chosen.push(meld)
      search(i + 1, total + score(meld))
      chosen.pop()
      meld.forEach((t) => used.delete(t.id))
    }
  }
  search(0, 0)
  const taken = new Set(best.flat().map((t) => t.id))
  return { groups: best, rest: sortRest(hand.filter((t) => !taken.has(t.id)), okey) }
}

export function arrangePairs(hand: Tile[], okey: Tile): { groups: Tile[][]; rest: Tile[] } {
  const groups = findPairs101(hand, okey) ?? []
  const taken = new Set(groups.flat().map((t) => t.id))
  return { groups, rest: sortRest(hand.filter((t) => !taken.has(t.id)), okey) }
}

export type Slots = (string | null)[]

/** Grupları aralarında boşluk bırakarak iki sıralı ıstakaya yerleştirir. */
export function layout(groups: Tile[][], rest: Tile[], cols: number): Slots {
  const slots: Slots = Array(cols * 2).fill(null)
  const flatAll = () => { const flat = [...groups.flat(), ...rest]; return slots.map((_, i) => flat[i]?.id ?? null) }
  // Perler satırlara aralıklı yerleşir; sığmazsa düz sıraya düşer.
  const cursor = [0, cols]
  const inMeld = new Set<number>()
  for (const group of groups) {
    const row = cursor[0] + group.length <= cols ? 0 : cursor[1] + group.length <= cols * 2 ? 1 : -1
    if (row < 0) return flatAll()
    for (const t of group) { inMeld.add(cursor[row]); slots[cursor[row]++] = t.id }
    cursor[row] += 1
  }
  // Kalan taşlar perlere değmeyen boş yuvalara, yer kalmazsa herhangi bir boş yuvaya gider.
  const touches = (i: number) => (i % cols > 0 && inMeld.has(i - 1)) || (i % cols < cols - 1 && inMeld.has(i + 1))
  const free = slots.map((id, i) => (id === null ? i : -1)).filter((i) => i >= 0)
  const order = [...free.filter((i) => !touches(i)), ...free.filter((i) => touches(i))]
  if (order.length < rest.length) return flatAll()
  rest.forEach((t, k) => { slots[order[k]] = t.id })
  return slots
}

/** El değiştiğinde oyuncunun dizilişini korur; yeni taş boş yuvaya gider. */
export function syncSlots(slots: Slots, hand: Tile[], cols: number): Slots {
  const ids = new Set(hand.map((t) => t.id))
  if (slots.length !== cols * 2) return layout([], hand, cols)
  const next = slots.map((id) => (id && ids.has(id) ? id : null))
  const placed = new Set(next)
  for (const t of hand) {
    if (placed.has(t.id)) continue
    let free = next.length - 1
    while (free >= 0 && next[free] !== null) free -= 1
    next[free] = t.id
  }
  return next
}

/** Istakada yan yana duran taş blokları (boşluk veya satır sonu ayırır). */
export function rackGroups(slots: Slots, hand: Tile[], cols: number): Tile[][] {
  const byId = new Map(hand.map((t) => [t.id, t]))
  const groups: Tile[][] = []
  let current: Tile[] = []
  slots.forEach((id, i) => {
    const tile = id ? byId.get(id) : undefined
    if (tile) current.push(tile)
    if (!tile || i % cols === cols - 1) { if (current.length) groups.push(current); current = [] }
  })
  return groups
}

export const validMelds = (groups: Tile[][], okey: Tile) =>
  groups.filter((g) => g.length >= 3 && evaluateMeld101(g, okey, okey).valid)

/** Taşı istenen yuvaya koyar; yuva doluysa taşları en yakın boşluğa doğru kaydırır. */
export function placeAt(slots: Slots, id: string, slot: number): Slots {
  const from = slots.indexOf(id)
  if (from < 0 || from === slot || slot < 0 || slot >= slots.length) return slots
  const result = [...slots]
  if (result[slot] === null) { result[slot] = id; result[from] = null; return result }
  result[from] = null
  let free = slot
  for (let d = 0; d < result.length; d += 1) {
    if (slot + d < result.length && result[slot + d] === null) { free = slot + d; break }
    if (slot - d >= 0 && result[slot - d] === null) { free = slot - d; break }
  }
  const step = free > slot ? -1 : 1
  for (let i = free; i !== slot; i += step) result[i] = result[i + step]
  result[slot] = id
  return result
}
