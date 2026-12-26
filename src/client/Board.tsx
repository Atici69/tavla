import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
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

interface DragState {
  from: number | 'bar'
  x: number
  y: number
  over: number | 'off' | null
}

interface Press {
  from: number | 'bar'
  x: number
  y: number
  id: number
  active: boolean
}

const DRAG_DISTANCE = 6

function dropTargetAt(x: number, y: number): number | 'off' | null {
  const element = document.elementFromPoint(x, y)?.closest('[data-drop]')
  if (!element) return null
  const value = element.getAttribute('data-drop')
  if (value === 'off') return 'off'
  const index = Number(value)
  return Number.isInteger(index) ? index : null
}

export default function Board({ state, you, canPlay, onRoll, onMove, onPass }: Props) {
  const [selected, setSelected] = useState<number | 'bar' | null>(null)
  const [drag, setDrag] = useState<DragState | null>(null)
  const press = useRef<Press | null>(null)
  // A drag finishes with a click on the board; ignore that click once.
  const skipClick = useRef(false)
  const myTurn = canPlay && state.currentPlayer === you && !state.winner
  const moves = useMemo(() => (myTurn ? getLegalNextMoves(state) : []), [state, myTurn])
  useEffect(() => { setSelected(null); setDrag(null) }, [state])

  useEffect(() => {
    const finishDrag = (event: PointerEvent, cancelled: boolean) => {
      const started = press.current
      if (!started || event.pointerId !== started.id) return
      press.current = null
      if (!started.active) return
      setDrag(null)
      const to = cancelled ? null : dropTargetAt(event.clientX, event.clientY)
      const move = to === null ? undefined
        : moves.filter((m) => m.from === started.from && m.to === to).sort((a, b) => a.die - b.die)[0]
      if (move) onMove(move)
      window.setTimeout(() => { skipClick.current = false }, 400)
    }
    const moveDrag = (event: PointerEvent) => {
      const started = press.current
      if (!started || event.pointerId !== started.id) return
      if (!started.active) {
        if (Math.hypot(event.clientX - started.x, event.clientY - started.y) < DRAG_DISTANCE) return
        started.active = true
        skipClick.current = true
      }
      event.preventDefault()
      setDrag({ from: started.from, x: event.clientX, y: event.clientY, over: dropTargetAt(event.clientX, event.clientY) })
    }
    const up = (event: PointerEvent) => finishDrag(event, false)
    const cancel = (event: PointerEvent) => finishDrag(event, true)
    window.addEventListener('pointermove', moveDrag, { passive: false })
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel)
    return () => {
      window.removeEventListener('pointermove', moveDrag)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
    }
  }, [moves, onMove])

  const startPress = (from: number | 'bar') => (event: ReactPointerEvent<HTMLElement>) => {
    if (!myTurn || !event.isPrimary) return
    if (event.pointerType === 'mouse' && event.button !== 0) return
    if (!moves.some((m) => m.from === from)) return
    skipClick.current = false
    press.current = { from, x: event.clientX, y: event.clientY, id: event.pointerId, active: false }
  }

  const source = drag ? drag.from : moves.some((m) => m.from === 'bar') ? 'bar' : selected
  const targets = moves.filter((m) => m.from === source)
  // Each player sees their own home board at the bottom right.
  const top = you === 'white' ? range(11, 0) : range(12, 23)
  const bottom = you === 'white' ? range(12, 23) : range(11, 0)

  const tap = (to: number | 'off') => {
    if (skipClick.current) { skipClick.current = false; return }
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
      drag?.from === index ? 'dragging' : '', drag?.over === index ? 'drag-over' : '',
    ]
    return (
      <button key={index} className={classes.join(' ')} data-drop={index} onClick={() => tap(index)}
        onPointerDown={startPress(index)} aria-label={`Hane ${index + 1}: ${p.count} pul`}>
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
          const canDrag = owner === you && moves.some((m) => m.from === 'bar')
          return count > 0 && (
            <i className={`checker ${owner} ${canDrag ? 'pulse' : ''}`}
              onPointerDown={canDrag ? startPress('bar') : undefined}>{count > 1 ? count : ''}</i>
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
      <div className={`tray ${drag?.over === 'off' ? 'drag-over' : ''}`} data-drop={targets.some((m) => m.to === 'off') ? 'off' : undefined}>
        <span>Toplanan · Sen {state.borneOff[you]} · Rakip {state.borneOff[you === 'white' ? 'black' : 'white']}</span>
        {targets.some((m) => m.to === 'off') && <button className="gold" onClick={() => tap('off')}>Pulu topla ⬆</button>}
      </div>
      {drag && <span className={`drag-ghost ${you}`} style={{ left: drag.x, top: drag.y }} aria-hidden />}
    </div>
  )
}
