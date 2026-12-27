import { useEffect } from 'react'
import { t as tx } from '../i18n'
import { getBackgammonResult, type BackgammonState } from '../shared/engine'
import { playSound } from './sound'

const TYPES = { single: 'tv.tekOyun', gammon: 'tv.mars', backgammon: 'tv.katmerli' } as const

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
    ? tx('tv.pesEdildi', { n: cube })
    : dropped
      ? tx('tv.katlamaReddedildi', { n: droppedPoints ?? 1 })
      : result && tx('tv.puan', { type: tx(TYPES[result.type]), n: result.points })
  return (
    <div className="sonuc-perde">
      <section className={`panel result ${won ? 'won' : ''}`} role="dialog" aria-modal="true" aria-labelledby="sonuc-baslik">
        {won && <div className="confetti" aria-hidden>{Array.from({ length: 24 }, (_, i) => <i key={i} style={{ left: `${(i * 41) % 100}%`, animationDelay: `${(i % 8) * 0.15}s` }} />)}</div>}
        <h2 id="sonuc-baslik">{won ? tx('tv.kazandin') : tx('tv.buElRakibin')}</h2>
        <p className="tur">{line}</p>
        {score && (
          <div className="mac-skoru" aria-label={tx('tv.macSkoru', { a: score.you, who: score.rivalName, b: score.rival })}>
            <span>{score.you}<small>{score.youName}</small></span>–<span>{score.rival}<small>{score.rivalName}</small></span>
          </div>
        )}
        {rivalWants && !waiting && <p className="muted">{tx('tv.rovansIstiyor')}</p>}
        {rivalGone && <p className="muted">{tx('tv.ayrildi')}</p>}
        <div className="row">
          <button className="gold" disabled={waiting} onClick={onAgain}>{waiting ? tx('tv.rakipBekleniyor') : tx('tv.rovans')}</button>
          <button className="ghost" onClick={onExit}>{tx('tv.lobiyeDon')}</button>
        </div>
        {extra}
      </section>
    </div>
  )
}
