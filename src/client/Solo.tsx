import { useEffect, useState } from 'react'
import { chooseBackgammonTurn, type BackgammonDifficulty } from '../shared/bot'
import { applyBackgammonMove, createBackgammonState, finishBackgammonTurn, getLegalNextMoves, rollBackgammonDice, type BackgammonState } from '../shared/engine'
import AdSlot from './AdSlot'
import Board from './Board'
import Result from './Result'

export default function Solo({ onExit }: { onExit: () => void }) {
  const [state, setState] = useState(() => createBackgammonState())
  const [level, setLevel] = useState<BackgammonDifficulty>('medium')
  // State right after the last roll. Undo restores it once per roll.
  const [snapshot, setSnapshot] = useState<BackgammonState | null>(null)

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

  const roll = () => {
    const rolled = rollBackgammonDice(state)
    setSnapshot(rolled)
    setState(rolled)
  }

  const move = (chosen: Parameters<typeof applyBackgammonMove>[1]) => {
    const next = applyBackgammonMove(state, chosen)
    if (!next.winner && getLegalNextMoves(next).length === 0) {
      setSnapshot(null)
      setState(finishBackgammonTurn(next))
    } else {
      setState(next)
    }
  }

  const canUndo = snapshot !== null && state !== snapshot && state.currentPlayer === 'white' && !state.winner

  const undo = () => {
    if (!canUndo || !snapshot) return
    setState(snapshot)
    setSnapshot(null)
  }

  return (
    <main className="stack-page play">
      <div className="row">
        <button className="ghost" onClick={onExit}>← Ana sayfa</button>
        <select value={level} onChange={(e) => setLevel(e.target.value as BackgammonDifficulty)} aria-label="Zorluk">
          <option value="easy">Kolay</option><option value="medium">Orta</option><option value="hard">Zor</option>
        </select>
        {canUndo && <button className="ghost" onClick={undo}>↶ Geri al</button>}
      </div>
      <p className="status">{state.winner ? 'Oyun bitti' : state.currentPlayer === 'white' ? 'Sıra sende' : 'Bilgisayar oynuyor…'}</p>
      {state.winner && <Result state={state} won={state.winner === 'white'} resigned={false} onAgain={() => { setSnapshot(null); setState(createBackgammonState()) }} onExit={onExit} />}
      <Board state={state} you="white" canPlay onRoll={roll} onMove={move}
        onPass={() => { setSnapshot(null); setState(finishBackgammonTurn(state)) }} />
      {state.winner && <AdSlot place="oyun" />}
    </main>
  )
}
