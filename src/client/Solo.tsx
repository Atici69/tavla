import { useEffect, useState } from 'react'
import { chooseBackgammonTurn, type BackgammonDifficulty } from '../shared/bot'
import { applyBackgammonMove, createBackgammonState, finishBackgammonTurn, getLegalNextMoves, rollBackgammonDice } from '../shared/engine'
import AdSlot from './AdSlot'
import Board from './Board'
import Result from './Result'

export default function Solo({ onExit }: { onExit: () => void }) {
  const [state, setState] = useState(() => createBackgammonState())
  const [level, setLevel] = useState<BackgammonDifficulty>('medium')

  // The computer plays one step at a time so its moves can be followed.
  useEffect(() => {
    if (state.currentPlayer !== 'black' || state.winner) return
    const timer = window.setTimeout(() => {
      if (state.dice.length === 0) return setState(rollBackgammonDice(state))
      const [move] = chooseBackgammonTurn(state, level)
      setState(move ? applyBackgammonMove(state, move) : finishBackgammonTurn(state))
    }, 700)
    return () => clearTimeout(timer)
  }, [state, level])

  return (
    <main className="stack-page">
      <div className="row">
        <button className="ghost" onClick={onExit}>← Ana sayfa</button>
        <select value={level} onChange={(e) => setLevel(e.target.value as BackgammonDifficulty)} aria-label="Zorluk">
          <option value="easy">Kolay</option><option value="medium">Orta</option><option value="hard">Zor</option>
        </select>
      </div>
      <p className="status">{state.winner ? 'Oyun bitti' : state.currentPlayer === 'white' ? 'Sıra sende' : 'Bilgisayar oynuyor…'}</p>
      {state.winner && <Result state={state} won={state.winner === 'white'} resigned={false} onAgain={() => setState(createBackgammonState())} onExit={onExit} />}
      <Board state={state} you="white" canPlay onRoll={() => setState(rollBackgammonDice(state))}
        onMove={(move) => {
          const next = applyBackgammonMove(state, move)
          setState(!next.winner && getLegalNextMoves(next).length === 0 ? finishBackgammonTurn(next) : next)
        }}
        onPass={() => setState(finishBackgammonTurn(state))} />
      <AdSlot place="oyun" />
    </main>
  )
}
