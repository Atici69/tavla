import { useEffect } from 'react'
import { getBackgammonResult, type BackgammonState } from '../shared/engine'
import { playSound } from './sound'

const TYPES = { single: 'Tek oyun', gammon: 'Mars', backgammon: 'Katmerli mars' }

interface Props {
  state: BackgammonState
  won: boolean
  resigned: boolean
  dropped?: boolean
  droppedPoints?: number
  /** Kabul edilen küpün değeri (el puanı bununla çarpılır). */
  cube?: number
  waiting?: boolean
  rivalWants?: boolean
  rivalGone?: boolean
  score?: { you: number; rival: number; youName: string; rivalName: string }
  onAgain: () => void
  onExit: () => void
  extra?: React.ReactNode
}

/** Oyun sonu ekranı: sonuç türü, maç skoru, rövanş. */
export default function Result({ state, won, resigned, dropped, droppedPoints, cube = 1, waiting, rivalWants, rivalGone, score, onAgain, onExit, extra }: Props) {
  useEffect(() => { playSound(won ? 'win' : 'lose') }, [won])
  const result = getBackgammonResult(state, cube)
  const line = resigned
    ? `Pes edildi · ${cube} puan`
    : dropped
      ? `Katlama reddedildi · ${droppedPoints ?? 1} puan`
      : result && `${TYPES[result.type]} · ${result.points} puan`
  return (
    <div className="sonuc-perde">
      <section className={`panel result ${won ? 'won' : ''}`} role="dialog" aria-modal="true" aria-labelledby="sonuc-baslik">
        {won && <div className="confetti" aria-hidden>{Array.from({ length: 24 }, (_, i) => <i key={i} style={{ left: `${(i * 41) % 100}%`, animationDelay: `${(i % 8) * 0.15}s` }} />)}</div>}
        <h2 id="sonuc-baslik">{won ? '🏆 Kazandın!' : 'Bu el rakibin'}</h2>
        <p className="tur">{line}</p>
        {score && (
          <div className="mac-skoru" aria-label={`Maç skoru: sen ${score.you}, ${score.rivalName} ${score.rival}`}>
            <span>{score.you}<small>{score.youName}</small></span>–<span>{score.rival}<small>{score.rivalName}</small></span>
          </div>
        )}
        {rivalWants && !waiting && <p className="muted">Rakibin rövanş istiyor!</p>}
        {rivalGone && <p className="muted">Rakibin masadan ayrıldı.</p>}
        <div className="row">
          <button className="gold" disabled={waiting} onClick={onAgain}>{waiting ? 'Rakip bekleniyor…' : 'Rövanş'}</button>
          <button className="ghost" onClick={onExit}>Lobiye dön</button>
        </div>
        {extra}
      </section>
    </div>
  )
}
