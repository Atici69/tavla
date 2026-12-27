import { useState } from 'react'
import { t as tx } from '../../i18n'
import type { Tile, Side, Placed } from '../domino/rules'

interface View {
  line: Placed[]; ends: [number, number] | null; turn: number; boneyard: number; counts: number[]; hand: Tile[]
  playable: { tile: string; side: Side }[]; hands: Tile[][] | null; opening: string | null
}
const key = (t: Tile) => `${Math.min(t[0], t[1])}-${Math.max(t[0], t[1])}`

/** Zar noktası düzeni (0-6). */
const DOTS: Record<number, number[]> = { 0: [], 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] }
function Half({ n }: { n: number }) {
  return <span className="dm-half" aria-hidden="true">{Array.from({ length: 9 }, (_, i) => <i key={i} className={DOTS[n].includes(i) ? 'on' : ''} />)}</span>
}
export function Domino({ tile, vertical, glow, onClick, label }: { tile: Tile; vertical?: boolean; glow?: boolean; onClick?: () => void; label?: string }) {
  const Tag = onClick ? 'button' : 'span'
  return (
    <Tag className={`dm-tile ${vertical ? 'v' : ''} ${glow ? 'glow' : ''}`} onClick={onClick} aria-label={label ?? `${tile[0]} ve ${tile[1]}`}>
      <Half n={tile[0]} /><b className="dm-bar" /><Half n={tile[1]} />
    </Tag>
  )
}

/** Yoldaki taşları soldan sağa sıralar: sola konanlar başa, sağa konanlar sona; sayılar uçlara uyacak biçimde döndürülür. */
function ordered(line: Placed[]): Tile[] {
  const out: Tile[] = []
  for (const p of line) {
    if (!out.length) { out.push(p.tile); continue }
    if (p.side === 'L') { const l = out[0][0]; out.unshift(p.tile[1] === l ? p.tile : [p.tile[1], p.tile[0]]) }
    else { const r = out[out.length - 1][1]; out.push(p.tile[0] === r ? p.tile : [p.tile[1], p.tile[0]]) }
  }
  return out
}

export default function DominoBoard({ view, seat, names, act }: { view: View; seat: number | null; names: string[]; act: (a: unknown) => void }) {
  const [choice, setChoice] = useState<string | null>(null)
  const mine = seat !== null && view.turn === seat
  const play = (tile: Tile) => {
    const k = key(tile)
    const sides = view.playable.filter((p) => p.tile === k)
    if (sides.length === 1) { act({ t: 'play', tile: k, side: sides[0].side }); setChoice(null) }
    else if (sides.length > 1) setChoice(k)
  }
  return (
    <div className="dm">
      <div className="dm-others">
        {view.counts.map((n, i) => i !== seat && <span key={i} className={`dm-other ${view.turn === i ? 'turn' : ''}`}>{names[i]} · {tx('dm.tas', { n })}</span>)}
        <span className="dm-other">{tx('dm.yigin', { n: view.boneyard })}</span>
      </div>
      <div className="dm-line" aria-label="Oyun yolu">
        {view.line.length === 0 && <p className="muted">{view.opening ? `Başlangıç taşı: ${view.opening}` : tx('dm.yolBos')}</p>}
        {ordered(view.line).map((t, i) => <Domino key={i} tile={t} vertical={t[0] === t[1]} />)}
      </div>
      {choice && mine && (
        <div className="dm-choice" role="group" aria-label="Taşı hangi uca koyalım">
          <button onClick={() => { act({ t: 'play', tile: choice, side: 'L' }); setChoice(null) }}>‹ Sol uca ({view.ends?.[0]})</button>
          <button onClick={() => { act({ t: 'play', tile: choice, side: 'R' }); setChoice(null) }}>Sağ uca ({view.ends?.[1]}) ›</button>
        </div>
      )}
      {seat !== null && (
        <div className="dm-hand">
          {view.hand.map((t) => {
            const ok = mine && view.playable.some((p) => p.tile === key(t))
            return <Domino key={key(t)} tile={t} glow={ok} onClick={ok ? () => play(t) : undefined} />
          })}
        </div>
      )}
      {mine && view.playable.length === 0 && (
        <div className="dm-actions">
          {view.boneyard > 0 ? <button className="g-btn primary" onClick={() => act({ t: 'draw' })}>{tx('dm.cek')}</button> : <button className="g-btn primary" onClick={() => act({ t: 'pass' })}>{tx('dm.pas')}</button>}
        </div>
      )}
      {view.hands && <div className="dm-reveal">{view.hands.map((h, i) => <div key={i}><b>{names[i]}</b> {h.map((t) => <Domino key={key(t)} tile={t} />)}</div>)}</div>}
    </div>
  )
}
