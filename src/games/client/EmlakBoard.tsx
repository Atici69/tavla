import { useState } from 'react'
import { BOARD, GROUPS } from '../emlak/board'
import type { EmlakState } from '../emlak/rules'
import { COLORS } from './KizmaBoard'

type View = EmlakState & { buildable: number[]; sellable: number[]; worth: number[] }
const FACES = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅']
const money = (n: number) => `${new Intl.NumberFormat('tr').format(n)} altın`

/** Karenin 11x11 tahtadaki yeri: Başlangıç sol üstte, saat yönünde. */
function place(i: number): [number, number] {
  if (i <= 10) return [i, 0]
  if (i <= 20) return [10, i - 10]
  if (i <= 30) return [10 - (i - 20), 10]
  return [0, 10 - (i - 30)]
}
const ICON: Record<string, string> = { baslangic: '🚩', firsat: '🍀', surpriz: '🎁', vergi: '🧾', mola: '☕', festival: '🎉', trafik: '🚦', ulasim: '🚌' }

export default function EmlakBoard({ view, seat, names, act }: { view: View; seat: number | null; names: string[]; act: (a: unknown) => void }) {
  const [focus, setFocus] = useState<number | null>(null)
  const mine = seat !== null && view.turn === seat
  const here = view.pos[view.turn]
  const show = focus ?? here
  const sq = BOARD[show]
  const owner = view.owner[show]
  return (
    <div className="em">
      <div className="em-board">
        {BOARD.map((b, i) => {
          const [x, y] = place(i)
          const own = view.owner[i]
          return (
            <button key={i} className={`em-sq ${focus === i ? 'focus' : ''} ${mine && view.buildable.includes(i) ? 'can' : ''}`} style={{ gridColumn: x + 1, gridRow: y + 1, borderColor: own !== null ? COLORS[own] : undefined }} onClick={() => setFocus(focus === i ? null : i)} aria-label={b.name}>
              {b.group !== undefined && <i className="em-strip" style={{ background: GROUPS[b.group].color }} />}
              <small>{ICON[b.kind] ?? ''}{b.name}</small>
              {view.houses[i] > 0 && <em>{view.houses[i] === 5 ? '🏨' : '🏠'.repeat(view.houses[i])}</em>}
              <span className="em-pawns">{view.pos.map((p, s) => (p === i && !view.out[s] ? <b key={s} style={{ background: COLORS[s] }} /> : null))}</span>
            </button>
          )
        })}
        <div className="em-center">
          <div className="em-dice" aria-live="polite">{view.dice ? `${FACES[view.dice[0]]} ${FACES[view.dice[1]]}` : '🎲 🎲'}</div>
          {view.card && <p className="em-card">{view.card}</p>}
          <div className="em-info">
            <b>{sq.name}</b>
            {sq.group !== undefined && <small>{GROUPS[sq.group].name} · fiyat {money(sq.price!)} · ev {money(sq.house!)}</small>}
            {sq.kind === 'ulasim' && <small>Fiyat {money(sq.price!)} · kira 25, 50, 100, 200 (sahip olunan sayıya göre)</small>}
            {(sq.kind === 'vergi' || sq.kind === 'trafik') && <small>{money(sq.tax!)} Festival kumbarasına gider</small>}
            {sq.kind === 'festival' && <small>Kumbarada {money(view.pot)}</small>}
            {owner !== null && owner !== undefined && <small>Sahibi: {names[owner]}{view.houses[show] ? ` · ${view.houses[show] === 5 ? 'otel' : `${view.houses[show]} ev`}` : ''}</small>}
            {mine && view.buildable.includes(show) && <button className="g-btn" onClick={() => act({ t: 'build', square: show })}>{view.houses[show] === 4 ? 'Otel dik' : 'Ev dik'} ({money(sq.house!)})</button>}
            {mine && view.sellable.includes(show) && <button className="g-btn" onClick={() => act({ t: 'sell', square: show })}>Ev sat (+{money(sq.house! / 2)})</button>}
          </div>
          {mine && (
            <div className="em-actions">
              {view.phase === 'zar' && <button className="g-btn primary" onClick={() => act({ t: 'roll' })}>Zar at</button>}
              {view.phase === 'satinal' && <>
                <button className="g-btn primary" onClick={() => act({ t: 'buy' })}>{BOARD[here].name} al ({money(BOARD[here].price!)})</button>
                <button className="g-btn" onClick={() => act({ t: 'skip' })}>Alma</button>
              </>}
              {view.phase === 'yonet' && <button className="g-btn primary" onClick={() => { setFocus(null); act({ t: 'end' }) }}>{view.dice && view.dice[0] === view.dice[1] ? 'Tekrar at' : 'Sırayı bitir'}</button>}
            </div>
          )}
          {!mine && <small className="muted">{names[view.turn]} oynuyor</small>}
          {mine && view.buildable.length > 0 && <small className="muted">Ev dikebileceğin arsalar parlıyor: {view.buildable.map((i) => BOARD[i].name).join(', ')}</small>}
          <ul className="em-log">{view.log.slice(-4).map((line, i) => <li key={i}>{line}</li>)}</ul>
        </div>
      </div>
      <div className="em-players">
        {view.cash.map((c, s) => (
          <span key={s} className={`${view.turn === s ? 'turn' : ''} ${view.out[s] ? 'out' : ''}`}>
            <i style={{ background: COLORS[s] }} />{names[s]} · {money(c)}{view.out[s] ? ' · iflas' : ` · servet ${money(view.worth[s])}`}
          </span>
        ))}
        <span>Tur {Math.floor(view.turns / view.players) + 1} / 30</span>
      </div>
    </div>
  )
}
