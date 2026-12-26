import { useEffect, useMemo, useState } from 'react'
import { getLegalNextMoves, type BackgammonMove, type BackgammonPlayer, type BackgammonState } from '../shared/engine'

const PIPS: Record<number, number[]> = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] }
const range = (from: number, to: number) => Array.from({ length: Math.abs(to - from) + 1 }, (_, i) => from + (to > from ? i : -i))

function Die({ value, index }: { value: number; index: number }) {
  return (
    <span className="die" style={{ animationDelay: `${index * 60}ms` }} aria-label={`Zar ${value}`}>
      {Array.from({ length: 9 }, (_, i) => <i key={i} className={PIPS[value].includes(i) ? 'pip' : ''} />)}
    </span>
  )
}

interface Props {
  state: BackgammonState
  you: BackgammonPlayer
  canPlay: boolean
  onRoll: () => void
  onMove: (move: BackgammonMove) => void
  onPass: () => void
}

export default function Board({ state, you, canPlay, onRoll, onMove, onPass }: Props) {
  const [selected, setSelected] = useState<number | 'bar' | null>(null)
  const myTurn = canPlay && state.currentPlayer === you && !state.winner
  const moves = useMemo(() => (myTurn ? getLegalNextMoves(state) : []), [state, myTurn])
  useEffect(() => setSelected(null), [state])

  const source = moves.some((m) => m.from === 'bar') ? 'bar' : selected
  const targets = moves.filter((m) => m.from === source)
  // Each player sees their own home board at the bottom right.
  const top = you === 'white' ? range(11, 0) : range(12, 23)
  const bottom = you === 'white' ? range(12, 23) : range(11, 0)

  const tap = (to: number | 'off') => {
    const move = targets.filter((m) => m.to === to).sort((a, b) => a.die - b.die)[0]
    if (move) return onMove(move)
    if (to !== 'off') setSelected(moves.some((m) => m.from === to) && selected !== to ? to : null)
  }

  const point = (index: number, isTop: boolean) => {
    const p = state.points[index]
    const classes = [
      'point', isTop ? 'top' : 'bottom', index % 2 ? 'dark' : 'light',
      source === index ? 'selected' : '', targets.some((m) => m.to === index) ? 'target' : '',
      source === null && moves.some((m) => m.from === index) ? 'movable' : '',
    ]
    return (
      <button key={index} className={classes.join(' ')} onClick={() => tap(index)} aria-label={`Hane ${index + 1}: ${p.count} pul`}>
        <span className="stack">
          {Array.from({ length: Math.min(p.count, 5) }, (_, i) => (
            <i key={i} className={`checker ${p.owner}`}>{i === 4 && p.count > 5 ? p.count : ''}</i>
          ))}
        </span>
      </button>
    )
  }

  const half = (indices: number[], isTop: boolean) => (
    <>
      <div className="quad">{indices.slice(0, 6).map((i) => point(i, isTop))}</div>
      <div className="bar">
        {(() => {
          const owner: BackgammonPlayer = isTop ? (you === 'white' ? 'black' : 'white') : you
          const count = state.bar[owner]
          return count > 0 && (
            <i className={`checker ${owner} ${owner === you && moves.some((m) => m.from === 'bar') ? 'pulse' : ''}`}>{count > 1 ? count : ''}</i>
          )
        })()}
      </div>
      <div className="quad">{indices.slice(6).map((i) => point(i, isTop))}</div>
    </>
  )

  return (
    <div className="board-wrap">
      <div className="board">
        <div className="half">{half(top, true)}</div>
        <div className="middle">
          {state.dice.map((die, i) => <Die key={`${state.currentPlayer}-${i}-${die}-${state.dice.length}`} value={die} index={i} />)}
          {myTurn && state.dice.length === 0 && <button className="gold big" onClick={onRoll}>🎲 Zar at</button>}
          {myTurn && state.dice.length > 0 && moves.length === 0 && <button className="gold" onClick={onPass}>Hamle yok, sırayı geç</button>}
        </div>
        <div className="half">{half(bottom, false)}</div>
      </div>
      <div className="tray">
        <span>Toplanan · Sen {state.borneOff[you]} · Rakip {state.borneOff[you === 'white' ? 'black' : 'white']}</span>
        {targets.some((m) => m.to === 'off') && <button className="gold" onClick={() => tap('off')}>Pulu topla ⬆</button>}
      </div>
    </div>
  )
}
