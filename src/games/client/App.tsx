import { useEffect, useState } from 'react'
import { GAMES, gameIds, isGameId, publicTables } from '../registry'
import type { GameId, Level } from '../core/types'
import GameShell from './GameShell'
import type { Mode } from './useGame'
import SiteBar from '../../site/SiteBar'
import { usePresence, NotesBell } from '../../site/FriendsPanel'
import { tableCode } from '../../okey/table/player'
import SudokuView from '../../puzzles/client/SudokuView'
import KelimeView from '../../puzzles/client/KelimeView'
import { LeaguePanel, QuestsPanel, TournamentsPanel } from './Compete'
import { locale, t } from '../../i18n'
import type { MessageKey } from '../../i18n/tr'
import './games.css'

const CLASSIC = [
  { id: 'okey', name: 'Klasik Okey', emoji: '🀄', line: 'Taşlarını diz, okeyi yakala.', link: '/okey/?oyun=okey' },
  { id: '101', name: '101 Okey', emoji: '🔟', line: '101 ile aç, perlerini işle.', link: '/okey/?oyun=101' },
  { id: 'tavla', name: 'Tavla', emoji: '🎯', line: 'Zarı at, pulları topla.', link: '/tavla/' },
]
const levelName = (l: Level) => t(`lobi.${l}` as MessageKey)
const line = (id: string) => t(`satir.${id}` as MessageKey)
const name = (id: string) => t(`oyun.${id}` as MessageKey)
interface TableRow { code: string; players: string[]; seats: number; playing: boolean; spectators: number }

function readMode(): { id: GameId; mode: Mode } | null {
  const q = new URLSearchParams(location.search)
  const id = q.get('oyun') ?? ''
  const code = (q.get('masa') ?? '').toUpperCase()
  if (!isGameId(id) || !/^[A-Z0-9]{6}$/.test(code)) return null
  const players = Number(q.get('oyuncu')) || GAMES[id].module.players[0]
  return { id, mode: { kind: 'cevrimici', code, players, level: 'orta', spectate: q.get('izle') === '1' } }
}

/** Oyun merkezi: bütün oyunlar tek yerde. */
type Puzzle = 'sudoku' | 'kelime'
const PUZZLES: { id: Puzzle; name: string; emoji: string; line: string }[] = [
  { id: 'sudoku', name: 'Sudoku', emoji: '🔢', line: 'Günün bulmacası, üç zorluk, alıştırma.' },
  { id: 'kelime', name: 'Kelime Bul', emoji: '🔤', line: '6 denemede günün kelimesini bul.' },
]

function Hub({ choose, puzzle }: { choose: (id: GameId) => void; puzzle: (id: Puzzle) => void }) {
  return (
    <main className="g-hub">
      <h1>{t('hub.baslik')}</h1>
      <p className="muted">{t('hub.alt')}</p>
      <div className="g-grid">
        {CLASSIC.map((g) => <a key={g.id} className="g-card" href={g.link}><span className="g-emoji">{g.emoji}</span><b>{name(g.id)}</b><small>{line(g.id)}</small></a>)}
        {gameIds().map((id) => (
          <button key={id} className="g-card" onClick={() => choose(id)}>
            <span className="g-emoji">{GAMES[id].info.emoji}</span><b>{name(id)}</b><small>{line(id)}</small>
          </button>
        ))}
      </div>
      <h2 className="g-sub">{t('hub.bulmacalar')}</h2>
      <div className="g-grid">
        {PUZZLES.map((p) => <button key={p.id} className="g-card" onClick={() => puzzle(p.id)}><span className="g-emoji">{p.emoji}</span><b>{name(p.id)}</b><small>{line(p.id)}</small></button>)}
      </div>
    </main>
  )
}

/** Oyunun lobisi: bilgisayara karşı, açık masalar, arkadaşla özel masa, izlenebilir masalar, kurallar. */
function GameLobby({ id, open, back }: { id: GameId; open: (mode: Mode) => void; back: () => void }) {
  const info = GAMES[id].info
  const options = GAMES[id].module.players
  const [players, setPlayers] = useState(options.includes(2) ? 2 : options[0])
  const [level, setLevel] = useState<Level>('orta')
  const [tables, setTables] = useState<{ open: TableRow[]; live: TableRow[] } | null>(null)
  useEffect(() => {
    const load = () => fetch(`/api/oyun/${id}/masalar`).then((r) => (r.ok ? r.json() as Promise<{ open: TableRow[]; live: TableRow[] }> : null)).then((d) => setTables(d)).catch(() => undefined)
    load()
    const t = window.setInterval(load, 10_000)
    return () => window.clearInterval(t)
  }, [id])
  const online = (code: string, spectate = false, count = players) => open({ kind: 'cevrimici', code, players: count, level, spectate })
  const quick = () => {
    const rows = tables?.open ?? publicTables(id).map((code) => ({ code, players: [], seats: 0, playing: false, spectators: 0 }))
    const waiting = rows.find((t) => !t.playing && t.players.length > 0 && t.players.length < t.seats)
    const empty = rows.find((t) => t.players.length === 0)
    online((waiting ?? empty ?? rows[0]).code, false, waiting?.seats || players)
  }
  return (
    <main className="g-lobby">
      <button className="g-btn" onClick={back}>{t('lobi.geri')}</button>
      <h1>{info.emoji} {name(id)}</h1>
      <p className="muted">{line(id)}</p>

      <section className="g-panel">
        <h2>{t('lobi.ayar')}</h2>
        <div className="g-row">
          {options.length > 1 && <label>{t('lobi.oyuncuSayisi')} <select value={players} onChange={(e) => setPlayers(Number(e.target.value))}>{options.map((n) => <option key={n} value={n}>{t('lobi.kisi', { n })}</option>)}</select></label>}
          <label>{t('lobi.seviye')} <select value={level} onChange={(e) => setLevel(e.target.value as Level)}>{(['kolay', 'orta', 'zor'] as Level[]).map((l) => <option key={l} value={l}>{levelName(l)}</option>)}</select></label>
        </div>
        <div className="g-row">
          <button className="g-btn primary" onClick={quick}>{t('lobi.hizli')}</button>
          <button className="g-btn" onClick={() => open({ kind: 'yerel', players, level })}>{t('lobi.bilgisayar')}</button>
          <button className="g-btn" onClick={() => online(tableCode())}>{t('lobi.ozel')}</button>
        </div>
      </section>

      <section className="g-panel">
        <h2>{t('lobi.acik')}</h2>
        <ul className="g-tables">
          {(tables?.open ?? []).map((row, i) => (
            <li key={row.code}>
              <span>{t('lobi.masa', { n: i + 1 })}</span>
              <small>{row.players.length ? `${row.players.join(', ')} · ${row.playing ? t('lobi.oyunda') : t('lobi.bekliyor')}` : t('lobi.bos')}{row.spectators ? ` · 👁 ${row.spectators}` : ''}</small>
              {row.playing ? <button className="g-btn" onClick={() => online(row.code, true, row.seats)}>{t('lobi.izle')}</button> : <button className="g-btn" onClick={() => online(row.code, false, row.seats || players)}>{t('lobi.otur')}</button>}
            </li>
          ))}
          {!tables && <li className="muted">{t('lobi.yukleniyor')}</li>}
        </ul>
        {tables && tables.live.length > 0 && <>
          <h3>{t('lobi.canli')}</h3>
          <ul className="g-tables">
            {tables.live.map((row) => <li key={row.code}><span>{row.players.join(', ')}</span><small>👁 {row.spectators}</small><button className="g-btn" onClick={() => online(row.code, true, row.seats)}>{t('lobi.izle')}</button></li>)}
          </ul>
        </>}
      </section>

      <section className="g-panel">
        <h2>{t('lobi.nasil')}</h2>
        {locale() !== 'tr' && <p className="muted small">{t('lobi.kurallarTr')}</p>}
        <ol className="g-help">{info.help.map((line, i) => <li key={i}>{line}</li>)}</ol>
      </section>
    </main>
  )
}

export default function App() {
  usePresence('oyunlar')
  const initial = readMode()
  const q = new URLSearchParams(location.search)
  const [game, setGame] = useState<GameId | null>(initial?.id ?? (isGameId(q.get('oyun') ?? '') ? q.get('oyun') as GameId : null))
  const [mode, setMode] = useState<Mode | null>(initial?.mode ?? null)
  const [puzzle, setPuzzle] = useState<Puzzle | null>(() => { const b = q.get('bulmaca'); return b === 'sudoku' || b === 'kelime' ? b : null })
  type Section = 'oyunlar' | 'turnuva' | 'lig' | 'gorev'
  const [section, setSection] = useState<Section>(() => { const b = q.get('bolum'); return b === 'turnuva' || b === 'lig' || b === 'gorev' ? b : 'oyunlar' })
  const goSection = (next: Section) => { setSection(next); setGame(null); setPuzzle(null); history.replaceState(null, '', next === 'oyunlar' ? location.pathname : `?bolum=${next}`) }
  const openPuzzle = (id: Puzzle | null) => { setPuzzle(id); history.replaceState(null, '', id ? `?bulmaca=${id}` : location.pathname) }

  const choose = (id: GameId | null) => { setGame(id); setMode(null); history.replaceState(null, '', id ? `?oyun=${id}` : location.pathname) }
  const open = (next: Mode) => {
    setMode(next)
    if (next.kind === 'cevrimici') history.replaceState(null, '', `?oyun=${game}&masa=${next.code}&oyuncu=${next.players}${next.spectate ? '&izle=1' : ''}`)
  }
  if (game && mode) return <GameShell key={JSON.stringify(mode)} id={game} mode={mode} onExit={() => choose(game)} />
  return (
    <div className="g-page">
      <SiteBar page="oyunlar" />
      {!game && !puzzle && (
        <nav className="g-tabs g-hub" aria-label="Bölümler">
          {([['oyunlar', t('bolum.oyunlar')], ['turnuva', t('bolum.turnuva')], ['lig', t('bolum.lig')], ['gorev', t('bolum.gorev')]] as [Section, string][]).map(([id, label]) => (
            <button key={id} className={`g-btn${section === id ? ' primary' : ''}`} aria-current={section === id} onClick={() => goSection(id)}>{label}</button>
          ))}
        </nav>
      )}
      {!game && !puzzle && section !== 'oyunlar' ? (
        <main className="g-lobby">
          {section === 'turnuva' && <TournamentsPanel initial={q.get('t')} />}
          {section === 'lig' && <LeaguePanel />}
          {section === 'gorev' && <QuestsPanel />}
        </main>
      ) : puzzle === 'sudoku' ? <SudokuView back={() => openPuzzle(null)} />
        : puzzle === 'kelime' ? <KelimeView back={() => openPuzzle(null)} />
          : game ? <GameLobby id={game} open={open} back={() => choose(null)} /> : <Hub choose={(id) => choose(id)} puzzle={openPuzzle} />}
      <NotesBell />
    </div>
  )
}
