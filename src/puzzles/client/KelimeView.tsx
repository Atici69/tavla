import { useEffect, useState } from 'react'
import { locale, t as tx } from '../../i18n'
import { helpFor } from '../../i18n/help'

const KELIME_HELP = [
  '6 denemede 5 harfli Türkçe kelimeyi bul.',
  'Yeşil: harf doğru yerde. Sarı: harf kelimede var ama başka yerde. Gri: harf kelimede yok.',
  'Günün kelimesi herkes için aynıdır; her gün bilirsen serin büyür.',
]
import { normalize, score, validGuess, WORDS } from '../words'
import { finishWord, loadToday, scoreGuess, type Today } from './api'

const ROWS = [['E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P', 'Ğ', 'Ü'], ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', 'Ş', 'İ'], ['Z', 'C', 'V', 'B', 'N', 'M', 'Ö', 'Ç']]
const TRIES = 6
interface Row { word: string; score: number[] }

/** Kelime Bul: 6 denemede 5 harfli kelimeyi bul. Günlük kelimenin cevabı sunucuda kalır; alıştırma tarayıcıda oynanır. */
export default function KelimeView({ back }: { back: () => void }) {
  const [today, setToday] = useState<Today | null>(null)
  const [practice, setPractice] = useState<string | null>(null)
  const [rows, setRows] = useState<Row[]>([])
  const [typed, setTyped] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [over, setOver] = useState(false)
  useEffect(() => { loadToday().then(setToday).catch((e: Error) => setMessage(e.message)) }, [])
  const doneToday = !practice && today?.streak?.done.includes(`kelime:${today.day}:gunluk`)
  const restart = (word: string | null) => { setPractice(word); setRows([]); setTyped(''); setMessage(''); setOver(false) }

  const submit = async () => {
    if (busy || over) return
    if (!validGuess(typed) || [...normalize(typed)].length !== 5) { setMessage(tx('kb.besHarf')); return }
    setBusy(true); setMessage('')
    try {
      const word = normalize(typed)
      const result = practice ? score(word, practice) : (await scoreGuess(word)).score
      const next = [...rows, { word, score: result }]
      setRows(next); setTyped('')
      const won = result.every((v) => v === 2)
      if (won || next.length >= TRIES) {
        setOver(true)
        if (practice) setMessage(won ? `Bildin! ${next.length}. denemede.` : `Kelime: ${practice}`)
        else if (today?.streak) {
          const r = await finishWord(next.map((x) => x.word))
          setMessage(r.won ? `Bildin! ${next.length}. denemede. Seri: ${r.streak} gün 🔥` : `Bugünün kelimesi: ${r.answer}. Yarın yeni kelime gelecek.`)
        } else setMessage(won ? `Bildin! ${next.length}. denemede.` : 'Bu sefer olmadı. Yarın yeni kelime gelecek.')
      }
    } catch (e) { setMessage((e as Error).message) } finally { setBusy(false) }
  }
  const key = (k: string) => {
    if (over) return
    if (k === 'ENTER') void submit()
    else if (k === 'SIL') setTyped([...typed].slice(0, -1).join(''))
    else if ([...typed].length < 5) setTyped(typed + k)
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter') key('ENTER')
      else if (e.key === 'Backspace') key('SIL')
      else if (/^\p{L}$/u.test(e.key)) key(e.key.toLocaleUpperCase('tr'))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  const letterState = new Map<string, number>()
  rows.forEach((r) => [...r.word].forEach((ch, i) => letterState.set(ch, Math.max(letterState.get(ch) ?? -1, r.score[i]))))
  const blank = Array.from({ length: Math.max(0, TRIES - rows.length - (over ? 0 : 1)) })

  return (
    <main className="g-lobby pz">
      <button className="g-btn" onClick={back}>{tx('pz.geri')}</button>
      <h1>🔤 {tx('oyun.kelime')}</h1>
      <p className="muted">{practice ? tx('kb.alistirma') : tx('kb.gunun', { day: today?.day ?? '' })}{today?.streak ? tx('pz.seri', { n: today.streak.kelime }) : ''}</p>
      <div className="g-row">
        <button className="g-btn" onClick={() => restart(practice ? null : WORDS[Math.floor(Math.random() * WORDS.length)])}>{practice ? tx('kb.gununBtn') : tx('pz.alistirmaBtn')}</button>
        {practice && over && <button className="g-btn primary" onClick={() => restart(WORDS[Math.floor(Math.random() * WORDS.length)])}>{tx('kb.yeni')}</button>}
      </div>
      {doneToday ? <p className="pz-ok">{tx('kb.oynadin')}</p> : (
        <section className="pz-wrap">
          <div className="kb-grid" aria-live="polite">
            {rows.map((r, i) => <div key={i} className="kb-row">{[...r.word].map((ch, j) => <span key={j} className={`kb-cell s${r.score[j]}`}>{ch}</span>)}</div>)}
            {!over && <div className="kb-row">{Array.from({ length: 5 }, (_, j) => <span key={j} className="kb-cell typing">{[...typed][j] ?? ''}</span>)}</div>}
            {blank.map((_, i) => <div key={`b${i}`} className="kb-row">{Array.from({ length: 5 }, (_, j) => <span key={j} className="kb-cell" />)}</div>)}
          </div>
          {message && <p className="pz-ok">{message}</p>}
          <div className="kb-keys">
            {ROWS.map((row, i) => <div key={i} className="kb-krow">
              {i === 2 && <button className="kb-key wide" onClick={() => key('ENTER')}>{tx('kb.gir')}</button>}
              {row.map((k) => <button key={k} className={`kb-key s${letterState.get(k) ?? 'x'}`} onClick={() => key(k)}>{k}</button>)}
              {i === 2 && <button className="kb-key wide" onClick={() => key('SIL')} aria-label="Sil">⌫</button>}
            </div>)}
          </div>
        </section>
      )}
      <section className="g-panel"><h2>{tx('lobi.nasil')}</h2><ol className="g-help">{helpFor('kelime', locale(), KELIME_HELP).map((line, i) => <li key={i}>{line}</li>)}</ol></section>
    </main>
  )
}
