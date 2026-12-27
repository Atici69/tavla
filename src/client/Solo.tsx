import { useEffect, useRef, useState } from 'react'
import { chooseBackgammonTurn, type BackgammonDifficulty } from '../shared/bot'
import { applyBackgammonMove, createBackgammonState, finishBackgammonTurn, getLegalNextMoves, rollBackgammonDice, type BackgammonMove, type BackgammonState } from '../shared/engine'
import Board from './Board'
import Result from './Result'
import { getSettings } from './settings'
import { pipCount, recordSolo } from './social'
import { load, save } from './storage'

const LEVELS: { id: BackgammonDifficulty; name: string }[] = [
  { id: 'easy', name: 'Kolay' }, { id: 'medium', name: 'Orta' }, { id: 'hard', name: 'Zor' },
]

export default function Solo({ onExit, onSettings }: { onExit: () => void; onSettings: () => void }) {
  const [state, setState] = useState(() => createBackgammonState())
  const [level, setLevel] = useState<BackgammonDifficulty>(() => (LEVELS.some((l) => l.id === load('tavla-seviye')) ? load('tavla-seviye') as BackgammonDifficulty : 'medium'))
  const [score, setScore] = useState({ you: 0, bot: 0 })
  // State right after the last roll. Undo restores it once per roll.
  const [snapshot, setSnapshot] = useState<BackgammonState | null>(null)
  // Bilgisayarın son turundaki hamleler tahtada iz olarak görünür.
  const [botTurn, setBotTurn] = useState<BackgammonMove[]>([])
  const recorded = useRef(false)

  // The computer plays one step at a time so its moves can be followed.
  useEffect(() => {
    if (state.currentPlayer !== 'black' || state.winner) return
    const delay = getSettings().motion ? 650 : 250
    const timer = window.setTimeout(() => {
      if (state.dice.length === 0) { setBotTurn([]); return setState(rollBackgammonDice(state)) }
      const [move] = chooseBackgammonTurn(state, level)
      if (move) setBotTurn((t) => [...t, move])
      setState(move ? applyBackgammonMove(state, move) : finishBackgammonTurn(state))
    }, delay)
    return () => clearTimeout(timer)
  }, [state, level])

  // Biten el bir kez kaydedilir (profilde "Bilgisayara karşı" bölümü).
  useEffect(() => {
    if (!state.winner) { recorded.current = false; return }
    if (recorded.current) return
    recorded.current = true
    recordSolo(level, state.winner === 'white')
    setScore((s) => (state.winner === 'white' ? { ...s, you: s.you + 1 } : { ...s, bot: s.bot + 1 }))
  }, [state.winner, level])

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
  const restart = () => { setSnapshot(null); setBotTurn([]); setState(createBackgammonState()) }
  const pickLevel = (value: BackgammonDifficulty) => { setLevel(value); save('tavla-seviye', value) }
  const yourTurn = state.currentPlayer === 'white' && !state.winner
  const levelName = LEVELS.find((l) => l.id === level)!.name

  return (
    <main className="play">
      <div className="masa-ust">
        <button className="ikon-dugme" onClick={onExit} aria-label="Lobiye dön">←</button>
        <div className="bosluk">
          <select value={level} onChange={(e) => pickLevel(e.target.value as BackgammonDifficulty)} aria-label="Zorluk seviyesi">
            {LEVELS.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </select>
        </div>
        <button className="ikon-dugme" onClick={onSettings} aria-label="Ayarlar">⚙</button>
      </div>
      <div className={`oyuncu-seridi ust-oyuncu${state.currentPlayer === 'black' && !state.winner ? ' sira' : ''}`}>
        <span className="avatar kucuk rakip" aria-hidden>🤖</span>
        <div className="bilgi"><b>Bilgisayar · {levelName}</b><small><i className="checker mini black" /> {pipCount(state.points, state.bar.black, 'black')} pip</small></div>
        <span className="skor">{score.bot}</span>
      </div>
      <Board state={state} you="white" canPlay onRoll={roll} onMove={move} lastMoves={yourTurn ? botTurn : []}
        onPass={() => { setSnapshot(null); setState(finishBackgammonTurn(state)) }} />
      <div className={`oyuncu-seridi alt-oyuncu${yourTurn ? ' sira' : ''}`}>
        <span className="avatar kucuk" aria-hidden>{(load('tavla-name').trim()[0] ?? 'S').toLocaleUpperCase('tr-TR')}</span>
        <div className="bilgi"><b>{load('tavla-name') || 'Sen'}</b><small><i className="checker mini white" /> {pipCount(state.points, state.bar.white, 'white')} pip</small></div>
        <span className="skor">{score.you}</span>
      </div>
      <div className="yan-alan">
        <p className="status" role="status">{state.winner ? 'Oyun bitti' : yourTurn ? (state.dice.length ? 'Sıra sende: pulunu seç' : 'Sıra sende: zar at') : 'Bilgisayar oynuyor…'}</p>
        <div className="eylem-cubugu">
          {canUndo && <button className="ghost" onClick={undo}>↶ Geri al</button>}
          {!state.winner && <button className="ghost" onClick={() => { if (confirm('Bu eli bırakıp yeni el başlatılsın mı?')) restart() }}>Yeni el</button>}
        </div>
      </div>
      {state.winner && (
        <Result state={state} won={state.winner === 'white'} resigned={false}
          score={{ you: score.you, rival: score.bot, youName: 'Sen', rivalName: 'Bilgisayar' }}
          onAgain={restart} onExit={onExit} />
      )}
    </main>
  )
}
