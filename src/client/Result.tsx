import { getBackgammonResult, type BackgammonState } from '../shared/engine'

const TYPES = { single: 'Tek oyun', gammon: 'Mars', backgammon: 'Katmerli mars' }

interface Props {
  state: BackgammonState
  won: boolean
  resigned: boolean
  dropped?: boolean
  droppedPoints?: number
  waiting?: boolean
  rivalWants?: boolean
  onAgain: () => void
  onExit: () => void
}

export default function Result({ state, won, resigned, dropped, droppedPoints, waiting, rivalWants, onAgain, onExit }: Props) {
  const result = getBackgammonResult(state)
  const line = resigned
    ? 'Pes edildi · 1 puan'
    : dropped
      ? `Katlama reddedildi · ${droppedPoints ?? 1} puan`
      : result && `${TYPES[result.type]} · ${result.points} puan`
  return (
    <section className={`panel center result ${won ? 'won' : ''}`}>
      {won && <div className="confetti" aria-hidden>{Array.from({ length: 24 }, (_, i) => <i key={i} style={{ left: `${(i * 41) % 100}%`, animationDelay: `${(i % 8) * 0.15}s` }} />)}</div>}
      <h2>{won ? '🏆 Kazandın!' : 'Bu el rakibin'}</h2>
      <p>{line}</p>
      {rivalWants && !waiting && <p>Rakibin rövanş istiyor!</p>}
      <div className="row">
        <button className="gold" disabled={waiting} onClick={onAgain}>{waiting ? 'Rakip bekleniyor…' : 'Rövanş'}</button>
        <button className="ghost" onClick={onExit}>Ana sayfa</button>
      </div>
    </section>
  )
}
