import { HOME, TRACK } from '../kizma/rules'
import { t as tx } from '../../i18n'

interface View { players: number; pawns: number[][]; turn: number; dice: number | null; moves: number[]; last: { seat: number; dice: number; captured: number | null } | null }

/** 11x11 tahta: 40 karelik yol, her köşenin başlangıç evi ve bitiş evi. */
const PATH: [number, number][] = [
  [4, 10], [4, 9], [4, 8], [4, 7], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6], [0, 5], [0, 4], [1, 4], [2, 4], [3, 4], [4, 4], [4, 3], [4, 2], [4, 1], [4, 0], [5, 0],
  [6, 0], [6, 1], [6, 2], [6, 3], [6, 4], [7, 4], [8, 4], [9, 4], [10, 4], [10, 5], [10, 6], [9, 6], [8, 6], [7, 6], [6, 6], [6, 7], [6, 8], [6, 9], [6, 10], [5, 10],
]
const LANES: [number, number][][] = [
  [[5, 9], [5, 8], [5, 7], [5, 6]], [[1, 5], [2, 5], [3, 5], [4, 5]], [[5, 1], [5, 2], [5, 3], [5, 4]], [[9, 5], [8, 5], [7, 5], [6, 5]],
]
const YARDS: [number, number][][] = [
  [[0, 9], [1, 9], [0, 10], [1, 10]], [[0, 0], [1, 0], [0, 1], [1, 1]], [[9, 0], [10, 0], [9, 1], [10, 1]], [[9, 9], [10, 9], [9, 10], [10, 10]],
]
export const COLORS = ['#e53935', '#1e88e5', '#43a047', '#fdd835']
export const COLOR_NAMES = ['Kırmızı', 'Mavi', 'Yeşil', 'Sarı']
/** 2 kişilik oyunda karşılıklı köşeler kullanılır. */
export const cornerOf = (players: number, seat: number) => (players === 2 ? seat * 2 : seat)
const FACES = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅']

export default function KizmaBoard({ view, seat, names, act }: { view: View; seat: number | null; names: string[]; act: (a: unknown) => void }) {
  const cells = new Map<string, { color?: string; start?: number; lane?: number }>()
  PATH.forEach(([x, y]) => cells.set(`${x},${y}`, {}))
  for (let c = 0; c < 4; c += 1) {
    cells.set(PATH[c * 10].join(','), { start: c })
    LANES[c].forEach(([x, y]) => cells.set(`${x},${y}`, { lane: c }))
    YARDS[c].forEach(([x, y]) => cells.set(`${x},${y}`, { lane: c }))
  }
  const pawnAt = new Map<string, { seat: number; pawn: number }>()
  view.pawns.forEach((list, s) => {
    const c = cornerOf(view.players, s)
    list.forEach((p, i) => {
      const at = p === -1 ? YARDS[c][i] : p >= TRACK ? LANES[c][p - TRACK] : PATH[(c * 10 + p) % TRACK]
      pawnAt.set(at.join(','), { seat: s, pawn: i })
    })
  })
  const mine = seat !== null && view.turn === seat
  return (
    <div className="kz">
      <div className="kz-board" role="grid" aria-label="Kızma Birader tahtası">
        {Array.from({ length: 121 }, (_, i) => {
          const x = i % 11, y = Math.floor(i / 11)
          const cell = cells.get(`${x},${y}`)
          if (!cell) return <span key={i} className="kz-empty" />
          const pawn = pawnAt.get(`${x},${y}`)
          const tint = cell.lane !== undefined ? COLORS[cell.lane] : cell.start !== undefined ? COLORS[cell.start] : undefined
          const movable = pawn && mine && pawn.seat === seat && view.moves.includes(pawn.pawn)
          return (
            <span key={i} className={`kz-cell ${cell.start !== undefined ? 'start' : ''}`} style={tint ? { background: `${tint}33`, borderColor: tint } : undefined}>
              {pawn && (
                <button className={`kz-pawn ${movable ? 'can' : ''}`} style={{ background: COLORS[cornerOf(view.players, pawn.seat)] }} disabled={!movable}
                  onClick={() => act({ t: 'move', pawn: pawn.pawn })} aria-label={`${names[pawn.seat]} piyon ${pawn.pawn + 1}${movable ? ', oynat' : ''}`} />
              )}
            </span>
          )
        })}
      </div>
      <div className="kz-center">
          <span className="kz-die" aria-live="polite">{view.dice ? FACES[view.dice] : view.last ? FACES[view.last.dice] : '🎲'}</span>
          {mine && view.dice === null && <button className="g-btn primary" onClick={() => act({ t: 'roll' })}>Zar at</button>}
          {mine && view.dice !== null && <small>{tx('kz.sec')}</small>}
          {!mine && <small>{names[view.turn]} oynuyor</small>}
      </div>
      <div className="kz-legend">
        {view.pawns.map((list, s) => (
          <span key={s} className={view.turn === s ? 'turn' : ''}><i style={{ background: COLORS[cornerOf(view.players, s)] }} />{names[s]} · evde {list.filter((p) => p >= TRACK).length}/4</span>
        ))}
      </div>
      {view.last?.captured != null && <p className="kz-note" role="status">{names[view.last.seat]}, {names[view.last.captured]} oyuncusunun piyonunu başa gönderdi!</p>}
    </div>
  )
}
export { HOME }
