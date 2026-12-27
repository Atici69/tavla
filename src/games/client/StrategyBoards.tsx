import { useState } from 'react'
import { t as tx } from '../../i18n'
import { name as squareName } from '../satranc/rules'

/** Satranç kare sırası: beyaz için 8. sıra üstte (a8 sol üst). */
function chessOrder(flip: boolean) {
  const out: number[] = []
  for (let row = 0; row < 8; row += 1) for (let col = 0; col < 8; col += 1) out.push(flip ? row * 8 + (7 - col) : (7 - row) * 8 + col)
  return out
}

const GLYPH: Record<string, string> = { K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘', P: '♙', k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' }

interface ChessView { board: string[]; turn: number; legal: string[]; last: { from: number; to: number } | null; check: boolean; captured: string[] }
export function ChessBoard({ view, seat, names, act }: { view: ChessView; seat: number | null; names: string[]; act: (a: unknown) => void }) {
  const [from, setFrom] = useState<number | null>(null)
  const [promo, setPromo] = useState<{ from: number; to: number } | null>(null)
  const mine = seat !== null && view.turn === seat
  const targets = from === null ? [] : view.legal.filter((m) => m.startsWith(`${from}-`)).map((m) => Number(m.split('-')[1].replace(/[qrbn]/, '')))
  const click = (i: number) => {
    if (!mine) return
    if (from !== null && targets.includes(i)) {
      if (view.legal.includes(`${from}-${i}q`)) { setPromo({ from, to: i }); return }
      act({ t: 'move', from, to: i }); setFrom(null); return
    }
    const own = view.board[i] !== '' && (view.board[i] === view.board[i].toUpperCase()) === (seat === 0)
    setFrom(own ? i : null)
  }
  const king = view.board.indexOf(view.turn === 0 ? 'K' : 'k')
  return (
    <div className="sb">
      <p className="sb-turn">{view.check ? tx('sb.sah') : ''}{tx('sb.oynuyor', { who: names[view.turn] })}</p>
      <div className="sb-board chess">
        {chessOrder(seat === 1).map((i) => {
          const dark = (Math.floor(i / 8) + (i % 8)) % 2 === 0
          const p = view.board[i]
          return (
            <button key={i} className={`sb-sq ${dark ? 'dark' : 'light'} ${from === i ? 'sel' : ''} ${targets.includes(i) ? 'target' : ''} ${view.last && (view.last.from === i || view.last.to === i) ? 'last' : ''} ${view.check && i === king ? 'check' : ''}`}
              onClick={() => click(i)} aria-label={`${squareName(i)}${p ? ` ${GLYPH[p]}` : ''}`}>
              {p && <span className={`sb-piece ${p === p.toUpperCase() ? 'w' : 'b'}`}>{GLYPH[p]}</span>}
            </button>
          )
        })}
      </div>
      {promo && (
        <div className="sb-promo" role="group" aria-label="Terfi taşı seç">
          {(['q', 'r', 'b', 'n'] as const).map((k) => <button key={k} onClick={() => { act({ t: 'move', ...promo, promo: k }); setPromo(null); setFrom(null) }}>{GLYPH[seat === 0 ? k.toUpperCase() : k]}</button>)}
        </div>
      )}
      <p className="sb-captured">{view.captured.map((p) => GLYPH[p]).join(' ')}</p>
    </div>
  )
}

interface DamaView { board: number[]; turn: number; legal: number[][]; last: number[] | null }
export function DamaBoard({ view, seat, names, act }: { view: DamaView; seat: number | null; names: string[]; act: (a: unknown) => void }) {
  const [path, setPath] = useState<number[]>([])
  const mine = seat !== null && view.turn === seat
  const matching = view.legal.filter((p) => path.every((v, i) => p[i] === v))
  const next = path.length ? [...new Set(matching.map((p) => p[path.length]).filter((v) => v !== undefined))] : []
  const starts = [...new Set(view.legal.map((p) => p[0]))]
  const click = (i: number) => {
    if (!mine) return
    if (!path.length || starts.includes(i) && !next.includes(i)) { setPath(starts.includes(i) ? [i] : []); return }
    if (!next.includes(i)) return
    const p = [...path, i]
    const exact = view.legal.find((l) => l.length === p.length && l.every((v, k) => v === p[k]))
    const longer = view.legal.some((l) => l.length > p.length && p.every((v, k) => l[k] === v))
    if (exact && !longer) { act({ t: 'move', path: p }); setPath([]) } else setPath(p)
  }
  const cells = Array.from({ length: 64 }, (_, k) => (seat === 1 ? 63 - k : k))
  const PIECE = ['⛀', '⛂', '⛁', '⛃']
  return (
    <div className="sb">
      <p className="sb-turn">{names[view.turn]} oynuyor{mine && view.legal.length && view.legal[0].length > 2 && Math.abs(view.legal[0][1] - view.legal[0][0]) > 1 ? ' · alma zorunlu' : ''}</p>
      <div className="sb-board dama">
        {cells.map((i) => (
          <button key={i} className={`sb-sq ${(Math.floor(i / 8) + i) % 2 ? 'dark' : 'light'} ${path.includes(i) ? 'sel' : ''} ${next.includes(i) || (!path.length && mine && starts.includes(i)) ? 'target' : ''} ${view.last?.includes(i) ? 'last' : ''}`} onClick={() => click(i)} aria-label={`kare ${i}`}>
            {view.board[i] >= 0 && <span className={`sb-disc ${view.board[i] % 2 ? 'b' : 'w'} ${view.board[i] >= 2 ? 'king' : ''}`} aria-label={PIECE[view.board[i]]}>{view.board[i] >= 2 ? '♛' : ''}</span>}
          </button>
        ))}
      </div>
    </div>
  )
}

interface DortView { board: number[]; turn: number; open: number[]; last: number | null }
export function DortBoard({ view, seat, names, act }: { view: DortView; seat: number | null; names: string[]; act: (a: unknown) => void }) {
  const mine = seat !== null && view.turn === seat
  return (
    <div className="sb">
      <p className="sb-turn">{names[view.turn]} oynuyor</p>
      <div className="sb-board dort">
        {view.board.map((v, i) => (
          <button key={i} className={`dt-cell ${view.last === i ? 'last' : ''}`} disabled={!mine || !view.open.includes(i % 7)} onClick={() => act({ t: 'drop', col: i % 7 })} aria-label={`sütun ${(i % 7) + 1}`}>
            {v >= 0 && <span className={`dt-disc p${v}`} />}
          </button>
        ))}
      </div>
    </div>
  )
}

interface ReversiView { board: number[]; turn: number; legal: number[]; last: number | null; counts: [number, number]; passed: boolean }
export function ReversiBoard({ view, seat, names, act }: { view: ReversiView; seat: number | null; names: string[]; act: (a: unknown) => void }) {
  const mine = seat !== null && view.turn === seat
  return (
    <div className="sb">
      <p className="sb-turn">⚫ {names[0]} {view.counts[0]} · ⚪ {names[1]} {view.counts[1]} · sıra: {names[view.turn]}{view.passed ? ' (rakip pas geçti)' : ''}</p>
      <div className="sb-board reversi">
        {view.board.map((v, i) => (
          <button key={i} className={`sb-sq green ${mine && view.legal.includes(i) ? 'target' : ''} ${view.last === i ? 'last' : ''}`} disabled={!mine || !view.legal.includes(i)} onClick={() => act({ t: 'place', sq: i })} aria-label={`kare ${i}`}>
            {v >= 0 && <span className={`sb-disc ${v ? 'w' : 'b'}`} />}
          </button>
        ))}
      </div>
    </div>
  )
}
