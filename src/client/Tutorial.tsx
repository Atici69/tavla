import { useEffect, useState } from 'react'
import { applyBackgammonMove, type BackgammonMove } from '../shared/engine'
import { TUTORIAL } from '../shared/tutorial'
import Board from './Board'

/** Etkileşimli ders: her adımda gerçek kurallarla, verilen zarla hedefi gerçekleştir. */
export default function Tutorial({ onDone }: { onDone: () => void }) {
  const [index, setIndex] = useState(0)
  const step = TUTORIAL[index]
  const [state, setState] = useState(step.state)
  const done = step.done(state)
  useEffect(() => { setState(TUTORIAL[index].state) }, [index])

  const move = (m: BackgammonMove) => {
    if (done) return
    try { setState(applyBackgammonMove(state, m)) } catch { /* kural dışı hamle tahtada zaten sunulmaz */ }
  }
  const last = index === TUTORIAL.length - 1
  // Hedefe ulaşmadan zarlar bittiyse adım baştan alınır.
  const stuck = !done && state.dice.length === 0

  return (
    <section className="panel" aria-label="Etkileşimli ders">
      <div className="ders-adimlari" aria-hidden>{TUTORIAL.map((s, i) => <i key={s.id} className={i < index ? 'tamam' : i === index ? 'simdi' : ''} />)}</div>
      <div className="ders-metni" style={{ margin: '10px 0' }}>
        <h3>{step.title}</h3>
        <p>{step.text}</p>
        {done ? <p className="tebrik" role="status">Harika, doğru yaptın!</p> : <p className="ipucu">{stuck ? 'Hedefe ulaşmadan zarlar bitti. Adımı yeniden dene.' : step.hint}</p>}
      </div>
      <Board state={state} you="white" canPlay={!done && !stuck} onRoll={() => undefined} onMove={move} onPass={() => undefined} />
      <div className="row" style={{ marginTop: 10 }}>
        {(stuck || (!done && state !== step.state)) && <button className="ghost" onClick={() => setState(step.state)}>Adımı baştan al</button>}
        {done && !last && <button className="gold" onClick={() => setIndex(index + 1)}>Sonraki adım →</button>}
        {done && last && <button className="gold" onClick={onDone}>Dersi bitir, oynamaya başla</button>}
      </div>
    </section>
  )
}
