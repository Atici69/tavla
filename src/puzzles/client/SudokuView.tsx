import { useEffect, useMemo, useState } from 'react'
import { locale, t as tx } from '../../i18n'
import type { MessageKey } from '../../i18n/tr'
import { helpFor } from '../../i18n/help'

const SUDOKU_HELP = [
  "Her satıra, sütuna ve kalın çizgili 3x3 kutuya 1'den 9'a kadar her rakam bir kez gelir.",
  'Bir kareye dokun, sonra alttan rakamı seç. Kurala uymayan rakam kırmızı görünür.',
  'Not modunda küçük aday rakamlar yazabilirsin. Günün bulmacasını her gün çözersen serin büyür.',
]
import { canPlace, generate, isSolved, type SudokuLevel } from '../sudoku'
import { seeded } from '../../games/core/types'
import { loadToday, sendSudoku, type Today } from './api'

const LEVELS: { id: SudokuLevel; name: string }[] = [{ id: 'kolay', name: 'Kolay' }, { id: 'orta', name: 'Orta' }, { id: 'zor', name: 'Zor' }]
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

/** Sudoku: günün bulmacası (sunucuda doğrulanır, seri sayılır) ya da sınırsız alıştırma. */
export default function SudokuView({ back }: { back: () => void }) {
  const [today, setToday] = useState<Today | null>(null)
  const [level, setLevel] = useState<SudokuLevel>('kolay')
  const [practice, setPractice] = useState(false)
  const [seed, setSeed] = useState(() => Date.now())
  const [error, setError] = useState('')
  useEffect(() => { loadToday().then(setToday).catch((e: Error) => setError(e.message)) }, [])
  const puzzle = useMemo(() => practice ? generate(seeded(seed), level).puzzle : today?.sudoku[level] ?? null, [practice, seed, level, today])
  if (!puzzle) return <main className="g-lobby"><button className="g-btn" onClick={back}>{tx('pz.geri')}</button><p className="muted">{error || tx('pz.yukleniyor')}</p></main>
  const done = !practice && today?.streak?.done.includes(`sudoku:${today.day}:${level}`)
  return (
    <main className="g-lobby pz">
      <button className="g-btn" onClick={back}>{tx('pz.geri')}</button>
      <h1>🔢 {tx('oyun.sudoku')}</h1>
      <p className="muted">{practice ? tx('pz.alistirma') : tx('pz.gunun', { day: today?.day ?? '' })}{today?.streak ? tx('pz.seri', { n: today.streak.sudoku }) : ''}</p>
      <div className="g-row">
        {LEVELS.map((l) => <button key={l.id} className={`g-btn${l.id === level ? ' primary' : ''}`} onClick={() => setLevel(l.id)}>{tx(`lobi.${l.id}` as MessageKey)}</button>)}
        <button className="g-btn" onClick={() => { setPractice(!practice); setSeed(Date.now()) }}>{practice ? tx('pz.gununBtn') : tx('pz.alistirmaBtn')}</button>
      </div>
      {done && <p className="pz-ok">{tx('pz.bugunCozdun')}</p>}
      <Board key={`${practice}:${seed}:${level}:${today?.day}`} puzzle={puzzle} onSolved={async (answer, seconds) => {
        if (practice || !today) return tx('pz.cozdun')
        try { const r = await sendSudoku(level, answer, seconds); setToday({ ...today, streak: today.streak && { ...today.streak, sudoku: r.streak, done: [...today.streak.done, `sudoku:${today.day}:${level}`] } }); return `${tx('pz.cozdun')}${tx('pz.seri', { n: r.streak })}` }
        catch (e) { return `Çözdün, ama kaydedemedim: ${(e as Error).message}` }
      }} />
      <section className="g-panel"><h2>{tx('lobi.nasil')}</h2><ol className="g-help">{helpFor('sudoku', locale(), SUDOKU_HELP).map((line, i) => <li key={i}>{line}</li>)}</ol></section>
    </main>
  )
}

function Board({ puzzle, onSolved }: { puzzle: number[]; onSolved: (answer: number[], seconds: number) => Promise<string> }) {
  const [grid, setGrid] = useState(puzzle)
  const [notes, setNotes] = useState<number[][]>(() => puzzle.map(() => []))
  const [pick, setPick] = useState<number | null>(null)
  const [noteMode, setNoteMode] = useState(false)
  const [started] = useState(() => Date.now())
  const [seconds, setSeconds] = useState(0)
  const [message, setMessage] = useState('')
  const solved = isSolved(puzzle, grid)
  useEffect(() => { if (solved) return; const t = window.setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000); return () => window.clearInterval(t) }, [solved, started])
  const put = (v: number) => {
    if (pick === null || puzzle[pick] || solved) return
    if (noteMode && v) { setNotes(notes.map((n, i) => (i === pick ? (n.includes(v) ? n.filter((x) => x !== v) : [...n, v].sort()) : n))); return }
    const next = grid.map((x, i) => (i === pick ? v : x))
    setGrid(next)
    if (isSolved(puzzle, next)) void onSolved(next, Math.floor((Date.now() - started) / 1000)).then(setMessage)
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (/^[1-9]$/.test(e.key)) put(Number(e.key)); if (e.key === 'Backspace' || e.key === '0') put(0) }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  return (
    <section className="pz-wrap">
      <div className="pz-bar"><span>⏱ {clock(seconds)}</span><button className={`g-btn${noteMode ? ' primary' : ''}`} onClick={() => setNoteMode(!noteMode)}>{tx('pz.not')}</button></div>
      <div className="sd-grid" role="grid" aria-label="Sudoku tahtası">
        {grid.map((v, i) => {
          const wrong = v !== 0 && !puzzle[i] && !canPlace(grid.map((x, j) => (j === i ? 0 : x)), i, v)
          const same = pick !== null && v !== 0 && grid[pick] === v
          return (
            <button key={i} role="gridcell" aria-label={`Satır ${Math.floor(i / 9) + 1}, sütun ${(i % 9) + 1}${v ? `: ${v}` : ''}`}
              className={`sd-cell${puzzle[i] ? ' given' : ''}${pick === i ? ' pick' : ''}${wrong ? ' wrong' : ''}${same ? ' same' : ''}${i % 9 % 3 === 2 && i % 9 !== 8 ? ' rb' : ''}${Math.floor(i / 9) % 3 === 2 && i < 72 ? ' bb' : ''}`}
              onClick={() => setPick(i)}>
              {v || <span className="sd-notes">{notes[i].join('')}</span>}
            </button>
          )
        })}
      </div>
      <div className="sd-pad">{[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => <button key={n} className="g-btn" onClick={() => put(n)}>{n}</button>)}<button className="g-btn" onClick={() => put(0)} aria-label="Sil">⌫</button></div>
      {solved && <p className="pz-ok">{message || tx('pz.cozdun')} {tx('pz.sure', { t: clock(seconds) })}</p>}
    </section>
  )
}
