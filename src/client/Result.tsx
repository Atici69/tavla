import { getBackgammonResult, type BackgammonState } from '../shared/engine'

const TYPES = { single: 'Tek oyun', gammon: 'Mars', backgammon: 'Katmerli mars' }

interface Props { state: BackgammonState; won: boolean; resigned: boolean; waiting?: boolean; rivalWants?: boolean; onAgain: () => void; onExit: () => void }

export default function Result({ state, won, resigned, waiting, rivalWants, onAgain, onExit }: Props) {
  const result = getBackgammonResult(state)
  return (
    <section className={`panel center result ${won ? 'won' : ''}`}>
      {won && <div className="confetti" aria-hidden>{Array.from({ length: 24 }, (_, i) => <i key={i} style={{ left: `${(i * 41) % 100}%`, animationDelay: `${(i % 8) * 0.15}s` }} />)}</div>}
      <h2>{won ? '🏆 Kazandın!' : 'Bu el rakibin'}</h2>
      <p>{resigned ? 'Pes edildi · 1 puan' : result && `${TYPES[result.type]} · ${result.points} puan`}</p>
      {rivalWants && !waiting && <p>Rakibin rövanş istiyor!</p>}
      <div className="row">
        <button className="gold" disabled={waiting} onClick={onAgain}>{waiting ? 'Rakip bekleniyor…' : 'Rövanş'}</button>
        <button className="ghost" onClick={onExit}>Ana sayfa</button>
      </div>
    </section>
  )
}
