import { useCallback, useEffect, useState } from 'react'
import { joinPlatform } from '../../site/platform'
import { roundsOf, TOURNAMENT_SIZES, type Period } from '../../site/competition'
import { GAMES } from '../registry'
import { t } from '../../i18n'
const tk = (key: string, vars?: Record<string, string | number>) => t(key as MessageKey, vars)
import type { MessageKey } from '../../i18n/tr'

const ALL = ['okey', '101', 'tavla', 'domino', 'kizma', 'emlak', 'satranc', 'dama', 'dorttas', 'reversi', 'sudoku', 'kelime']
const gameName = (g: string) => (ALL.includes(g) ? t(`oyun.${g}` as MessageKey) : g)
const PERIODS: Period[] = ['gun', 'hafta', 'ay']

async function api<T>(path: string, body?: unknown): Promise<T> {
  const r = await fetch(`/api/platform/${path}`, body === undefined ? { credentials: 'same-origin' } : { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const data = await r.json().catch(() => ({})) as T & { error?: string }
  if (!r.ok) throw new Error(data.error ?? 'Bağlantı sorunu, tekrar dene.')
  return data
}

// ---------- Liderlik ----------
interface LeagueRow { id: string; name: string; avatar: string; points: number; wins: number; played: number }
export function LeaguePanel() {
  const [game, setGame] = useState('hepsi')
  const [period, setPeriod] = useState<Period>('hafta')
  const [rows, setRows] = useState<LeagueRow[] | null>(null)
  const [me, setMe] = useState<string | null>(null)
  useEffect(() => { joinPlatform().then((p) => setMe(p?.id ?? null)) }, [])
  useEffect(() => {
    setRows(null)
    api<{ rows: LeagueRow[] }>(`lig?oyun=${game}&donem=${period}`).then((d) => setRows(d.rows)).catch(() => setRows([]))
  }, [game, period])
  return (
    <section className="g-panel">
      <h2>{tk('lig.baslik')}</h2>
      <p className="muted small">{tk('lig.not')}</p>
      <div className="g-row">
        <select value={game} onChange={(e) => setGame(e.target.value)} aria-label="Oyun"><option value="hepsi">{tk('lig.hepsi')}</option>{ALL.map((g) => <option key={g} value={g}>{gameName(g)}</option>)}</select>
        {PERIODS.map((p) => <button key={p} className={`g-btn${period === p ? ' primary' : ''}`} onClick={() => setPeriod(p)}>{tk(`lig.${p}`)}</button>)}
      </div>
      <ol className="lg-list">
        {rows?.map((r, i) => (
          <li key={r.id} className={r.id === me ? 'ben' : ''}>
            <span className="lg-rank">{i < 3 ? ['🥇', '🥈', '🥉'][i] : i + 1}</span>
            <span className="lg-name">{r.avatar} {r.name}</span>
            <span className="lg-pts"><b>{r.points}</b> {tk('lig.puan')}</span>
            <small className="muted">{r.wins}/{r.played}</small>
          </li>
        ))}
      </ol>
      {rows && rows.length === 0 && <p className="muted">{tk('lig.bos')}</p>}
      {!rows && <p className="muted">…</p>}
    </section>
  )
}

// ---------- Görevler ----------
interface QuestRow { id: string; period: 'gun' | 'hafta'; title: string; goal: number; xp: number; progress: number; claimed: boolean }
export function QuestsPanel() {
  const [data, setData] = useState<{ quests: QuestRow[]; xp: number; level: number } | null>(null)
  const [error, setError] = useState('')
  const load = useCallback(() => joinPlatform().then(() => api<{ quests: QuestRow[]; xp: number; level: number }>('gorevler')).then(setData).catch((e: Error) => setError(e.message)), [])
  useEffect(() => { void load() }, [load])
  const claim = (id: string) => api<{ quests: QuestRow[]; xp: number; level: number }>('gorevler/al', { id }).then(setData).catch((e: Error) => setError(e.message))
  if (!data) return <section className="g-panel"><h2>{tk('gorev.baslik')}</h2><p className="muted">{error || '…'}</p></section>
  const group = (period: 'gun' | 'hafta', title: string) => (
    <>
      <h3>{title}</h3>
      <ul className="q-list">
        {data.quests.filter((q) => q.period === period).map((q) => (
          <li key={q.id}>
            <div><b>{tk(`gorev.${q.id}`)}</b><progress max={q.goal} value={q.progress} aria-label={`${q.progress} / ${q.goal}`} /><small className="muted">{q.progress} / {q.goal} · +{q.xp} XP</small></div>
            {q.claimed ? <span className="q-done">{tk('gorev.alindi')}</span>
              : <button className="g-btn primary" disabled={q.progress < q.goal} onClick={() => void claim(q.id)}>{tk('gorev.al')}</button>}
          </li>
        ))}
      </ul>
    </>
  )
  return (
    <section className="g-panel">
      <h2>{tk('gorev.baslik')}</h2>
      <p className="muted small">{tk('gorev.not', { level: data.level, xp: data.xp })}</p>
      {error && <p className="pcard-error">{error}</p>}
      {group('gun', tk('gorev.bugun'))}
      {group('hafta', tk('gorev.hafta'))}
    </section>
  )
}

// ---------- Turnuvalar ----------
interface TRow { id: string; game: string; name: string; size: number; status: 'kayit' | 'oynaniyor' | 'bitti'; joined: number; winner: string | null; created_at: number }
interface TView extends Omit<TRow, 'joined'> {
  players: { id: string; name: string; avatar: string | null }[]
  matches: { round: number; slot: number; a: string | null; b: string | null; winner: string | null; how: string | null; code: string | null; deadline: number | null }[]
}
const STATUS = { kayit: 'tr.kayitAcik', oynaniyor: 'tr.oynaniyor', bitti: 'tr.bitti' }

export function TournamentsPanel({ initial }: { initial: string | null }) {
  const [open, setOpen] = useState<string | null>(initial)
  const [list, setList] = useState<{ games: string[]; list: TRow[] } | null>(null)
  const [form, setForm] = useState({ game: 'satranc', size: 8, name: '' })
  const [error, setError] = useState('')
  const load = useCallback(() => api<{ games: string[]; list: TRow[] }>('turnuvalar').then(setList).catch(() => setList({ games: [], list: [] })), [])
  useEffect(() => { void load() }, [load])
  const show = (id: string | null) => { setOpen(id); history.replaceState(null, '', id ? `?bolum=turnuva&t=${id}` : '?bolum=turnuva') }
  if (open) return <TournamentView id={open} back={() => { show(null); void load() }} />
  const create = async () => {
    setError('')
    try { await joinPlatform(); const r = await api<{ id: string }>('turnuvalar', form); show(r.id) } catch (e) { setError((e as Error).message) }
  }
  return (
    <>
      <section className="g-panel">
        <h2>{tk('tr.ac')}</h2>
        <p className="muted small">{tk('tr.acNot')}</p>
        <div className="g-row">
          <select value={form.game} onChange={(e) => setForm({ ...form, game: e.target.value })} aria-label="Oyun">{(list?.games ?? []).map((g) => <option key={g} value={g}>{gameName(g)}</option>)}</select>
          <select value={form.size} onChange={(e) => setForm({ ...form, size: Number(e.target.value) })} aria-label="Kişi sayısı">{TOURNAMENT_SIZES.map((n) => <option key={n} value={n}>{tk('tr.kisi', { n })}</option>)}</select>
          <input value={form.name} maxLength={40} placeholder={tk('tr.ad')} onChange={(e) => setForm({ ...form, name: e.target.value })} aria-label={tk('tr.ad')} />
          <button className="g-btn primary" onClick={() => void create()}>{tk('tr.acBtn')}</button>
        </div>
        {error && <p className="pcard-error" role="alert">{error}</p>}
      </section>
      <section className="g-panel">
        <h2>{tk('tr.liste')}</h2>
        <ul className="g-tables">
          {list?.list.map((r) => (
            <li key={r.id}>
              <span>{GAMES[r.game as 'satranc']?.info.emoji ?? '🏆'} {r.name}</span>
              <small>{gameName(r.game)} · {r.status === 'kayit' ? tk('tr.kayit', { n: r.joined, max: r.size }) : tk(STATUS[r.status])}</small>
              <button className="g-btn" onClick={() => show(r.id)}>{r.status === 'kayit' ? tk('tr.katil') : tk('tr.tablo')}</button>
            </li>
          ))}
          {list && list.list.length === 0 && <li className="muted">{tk('tr.yok')}</li>}
          {!list && <li className="muted">…</li>}
        </ul>
      </section>
    </>
  )
}

function TournamentView({ id, back }: { id: string; back: () => void }) {
  const [view, setView] = useState<TView | null>(null)
  const [me, setMe] = useState<string | null>(null)
  const [error, setError] = useState('')
  const load = useCallback(() => api<TView>(`turnuva/${id}`).then(setView).catch((e: Error) => setError(e.message)), [id])
  useEffect(() => {
    joinPlatform().then((p) => setMe(p?.id ?? null))
    void load()
    const timer = window.setInterval(() => void load(), 15_000)
    return () => window.clearInterval(timer)
  }, [load])
  const act = (what: 'katil' | 'ayril') => joinPlatform().then(() => api<TView>(`turnuva/${id}/${what}`, {})).then(setView).catch((e: Error) => setError(e.message))
  if (!view) return <section className="g-panel"><button className="g-btn" onClick={back}>{tk('tr.geri')}</button><p className="muted">{error || '…'}</p></section>
  const name = (pid: string | null) => (pid ? view.players.find((p) => p.id === pid)?.name ?? 'Oyuncu' : '—')
  const inside = view.players.some((p) => p.id === me)
  const mine = view.matches.find((m) => !m.winner && m.code && (m.a === me || m.b === me))
  const link = (code: string, watch = false) => `/oyunlar/?oyun=${view.game}&masa=${code}&oyuncu=2${watch ? '&izle=1' : ''}`
  const rounds = Array.from({ length: roundsOf(view.size) }, (_, r) => r)
  return (
    <section className="g-panel">
      <button className="g-btn" onClick={back}>{tk('tr.geri')}</button>
      <h2>🏆 {view.name}</h2>
      <p className="muted">{gameName(view.game)} · {tk('tr.kisi', { n: view.size })} · {tk(STATUS[view.status])}{view.winner ? tk('tr.sampiyon', { who: name(view.winner) }) : ''}</p>
      {error && <p className="pcard-error" role="alert">{error}</p>}
      {view.status === 'kayit' && (
        <div className="g-row">
          <span>{tk('tr.oyuncu', { n: view.players.length, max: view.size })}</span>
          {inside ? <button className="g-btn" onClick={() => void act('ayril')}>{tk('tr.sil')}</button> : <button className="g-btn primary" onClick={() => void act('katil')}>{tk('tr.katil')}</button>}
          <button className="g-btn" onClick={() => void navigator.clipboard?.writeText(`${location.origin}/oyunlar/?bolum=turnuva&t=${view.id}`)}>{tk('tr.kopyala')}</button>
        </div>
      )}
      {mine && <p className="pz-ok">{tk('tr.siradaki', { a: name(mine.a), b: name(mine.b) })} <a href={link(mine.code!)}>{tk('tr.masayaGit')}</a>. {tk('tr.elenir')}</p>}
      {view.status === 'kayit'
        ? <ul className="tr-players">{view.players.map((p) => <li key={p.id}>{p.avatar} {p.name}</li>)}</ul>
        : (
          <div className="tr-bracket">
            {rounds.map((r) => (
              <div key={r} className="tr-round">
                <h3>{roundLabel(r, view.size)}</h3>
                {Array.from({ length: view.size / 2 ** (r + 1) }, (_, slot) => {
                  const m = view.matches.find((x) => x.round === r && x.slot === slot)
                  return (
                    <div key={slot} className="tr-match">
                      {[m?.a ?? null, m?.b ?? null].map((p, i) => <span key={i} className={m?.winner && m.winner === p ? 'win' : m?.winner ? 'lose' : ''}>{name(p)}</span>)}
                      {m?.how === 'hukmen' && <small className="muted">{tk('tr.hukmen')}</small>}
                      {m && !m.winner && m.code && <a className="tr-watch" href={link(m.code, !(m.a === me || m.b === me))}>{m.a === me || m.b === me ? tk('tr.oyna') : tk('tr.izle')}</a>}
                    </div>
                  )
                })}
              </div>
            ))}
          </div>
        )}
    </section>
  )
}

/** Tur adı seçili dilde: Final, Yarı final, Çeyrek final, Son N. */
function roundLabel(round: number, size: number) {
  const left = size / 2 ** round
  return left === 2 ? tk('tr.final') : left === 4 ? tk('tr.yari') : left === 8 ? tk('tr.ceyrek') : tk('tr.son', { n: left })
}
