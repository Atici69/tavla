import { useEffect, useState, type ComponentType } from 'react'
import { t as tx } from '../../i18n'
import type { MessageKey } from '../../i18n/tr'
import { GAMES } from '../registry'
import type { GameId } from '../core/types'
import { useGame, type Mode } from './useGame'
import DominoBoard from './DominoBoard'
import KizmaBoard from './KizmaBoard'
import EmlakBoard from './EmlakBoard'
import { ChessBoard, DamaBoard, DortBoard, ReversiBoard } from './StrategyBoards'
import ChatModeration, { useBlocked } from '../../site/ChatModeration'
import InviteFriends from '../../site/InviteFriends'
import { QUICK_LINES } from '../../site/chat'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const BOARDS: Partial<Record<GameId, ComponentType<any>>> = { domino: DominoBoard, kizma: KizmaBoard, emlak: EmlakBoard, satranc: ChessBoard, dama: DamaBoard, dorttas: DortBoard, reversi: ReversiBoard }

/** Ortak masa çerçevesi: oyuncular, süre, izleyici sayısı, sohbet, arkadaş çağırma, sonuç ve rövanş. */
export default function GameShell({ id, mode, onExit }: { id: GameId; mode: Mode; onExit: () => void }) {
  const { table, error, status, act, turn, result, say, start, rematch } = useGame(id, mode)
  const info = GAMES[id].info
  const online = mode.kind === 'cevrimici'
  const blocked = useBlocked(online)
  const [chatOpen, setChatOpen] = useState(false)
  const [text, setText] = useState('')
  const [now, setNow] = useState(Date.now())
  const [copied, setCopied] = useState(false)
  const [muted, setMuted] = useState<number[]>([])
  useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), 500); return () => window.clearInterval(t) }, [])
  useEffect(() => { document.title = `${info.name} · Ultra Oyun` }, [info.name])

  const Board = BOARDS[id]
  const link = online ? `${location.origin}/oyunlar/?oyun=${id}&masa=${mode.code}` : ''
  const share = async () => {
    const message = `${info.name} masama gel: ${link}`
    if (navigator.share) { navigator.share({ text: message }).catch(() => undefined); return }
    await navigator.clipboard?.writeText(link).catch(() => undefined)
    setCopied(true)
  }
  const visibleChat = (table?.chat ?? []).filter((l) => !muted.includes(l.seat) && !(table?.pids[l.seat] && blocked.ids.has(table.pids[l.seat]!)))
  const left = table?.deadline ? Math.max(0, Math.ceil((table.deadline - now) / 1000)) : 0

  return (
    <div className={`g-table g-${id}`}>
      <header className="g-head">
        <button className="g-btn" onClick={onExit} aria-label={tx('masa.cikEtiket')}>{tx('masa.cik')}</button>
        <b>{info.emoji} {tx(`oyun.${id}` as MessageKey)}</b>
        <span className="g-tools">
          {online && table && table.spectators > 0 && <span className="g-watch" title={tx('masa.izleyici')}>👁 {table.spectators}</span>}
          {online && !mode.spectate && <InviteFriends game={id} code={mode.code} />}
          {online && <button className="g-btn" onClick={() => setChatOpen(!chatOpen)} aria-expanded={chatOpen}>💬</button>}
        </span>
      </header>

      {status && <p className="g-status" role="status">{status}</p>}
      {error && <p className="g-error" role="alert">{error}</p>}

      {table && (
        <div className="g-seats">
          {table.names.map((n, i) => (
            <span key={i} className={`g-seat ${turn === i ? 'turn' : ''} ${online && table.started && !table.online[i] && table.pids[i] ? 'away' : ''}`}>
              {n}{i === table.seat ? tx('masa.sen') : ''}{turn === i && left > 0 && online ? ` · ${tx('masa.sn', { n: left })}` : ''}
            </span>
          ))}
        </div>
      )}

      {table && !table.started && table.tournament && (
        <div className="g-wait">
          <p>{tx('masa.turnuvaBekle')}</p>
          <p className="muted">{tx('masa.turnuvaNot')}</p>
          <a className="g-btn" href={`/oyunlar/?bolum=turnuva&t=${table.tournament}`}>{tx('masa.turnuvaTablosu')}</a>
        </div>
      )}

      {table && !table.started && !table.tournament && (
        <div className="g-wait">
          <p>{tx('masa.bekliyor', { n: table.names.filter((_, i) => table.pids[i]).length, max: table.players })}</p>
          <p className="muted">{tx('masa.bekliyorNot')}</p>
          <div className="g-row">
            <button className="g-btn primary" onClick={start}>{tx('masa.bilgisayarla')}</button>
            <button className="g-btn" onClick={share}>{copied ? tx('masa.kopyalandi') : tx('masa.baglanti')}</button>
          </div>
        </div>
      )}

      {table?.started && Board && table.view != null && <Board view={table.view} seat={table.seat} names={table.names} act={act} />}

      {result && table && (
        <div className="g-result" role="dialog" aria-label="Oyun sonucu">
          <h3>{result.winners.length === 0 ? tx('masa.berabere') : result.winners.includes(table.seat ?? -1) ? tx('masa.kazandin') : tx('masa.kazandi', { who: result.winners.map((w) => table.names[w]).join(', ') })}</h3>
          <p className="muted">{result.reason}</p>
          <ul>{table.names.map((n, i) => <li key={i}>{n}: {result.scores[i]}</li>)}</ul>
          {table.summary && <Summary summary={table.summary} names={table.names} seat={table.seat} />}
          {table.tournament
            ? <a className="g-btn primary" href={`/oyunlar/?bolum=turnuva&t=${table.tournament}`}>{tx('masa.turnuvayaDon')}</a>
            : (mode.kind === 'yerel' || !mode.spectate) && <button className="g-btn primary" onClick={rematch}>{tx('masa.yeniden')}</button>}
          <button className="g-btn" onClick={onExit}>{tx('masa.lobi')}</button>
        </div>
      )}

      {online && chatOpen && table && (
        <aside className="g-chat">
          <div className="g-chat-head"><b>{tx('masa.sohbet')}</b><button onClick={() => setChatOpen(false)} aria-label={tx('masa.sohbetKapat')}>✕</button></div>
          <ul>
            {visibleChat.map((line) => (
              <li key={`${line.at}-${line.seat}`} className={line.seat === table.seat ? 'ben' : ''}>
                {line.seat !== table.seat
                  ? <ChatModeration name={line.name} pid={table.pids[line.seat] ?? null} text={line.text} context={`${id}:${mode.code}`} onMute={() => setMuted([...muted, line.seat])} onBlocked={blocked.add} />
                  : <b>{tx('masa.senKisa')}</b>}
                <span>{line.text}</span>
              </li>
            ))}
          </ul>
          {!mode.spectate && <>
            <div className="g-quick">{QUICK_LINES.slice(0, 6).map((q) => <button key={q} onClick={() => say(q)}>{q}</button>)}</div>
            <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) say(text); setText('') }}>
              <input value={text} onChange={(e) => setText(e.target.value)} maxLength={200} placeholder={tx('masa.mesaj')} aria-label="Mesaj" />
              <button className="g-btn primary">{tx('masa.gonder')}</button>
            </form>
          </>}
        </aside>
      )}
    </div>
  )
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

/** Oyun sonu özeti: süre, toplam hamle, oyuncu başına hamle ve ortalama düşünme süresi. */
function Summary({ summary, names, seat }: { summary: { moves: number[]; seconds: number }; names: string[]; seat: number | null }) {
  const total = summary.moves.reduce((a, b) => a + (b ?? 0), 0)
  if (!total) return null
  const mine = seat !== null ? summary.moves[seat] ?? 0 : 0
  return (
    <div className="g-summary">
      <b>{tx('ozet.baslik')}</b>
      <span>{tx('ozet.sure', { t: clock(summary.seconds), n: total })}</span>
      {seat !== null && mine > 0 && <span>{tx('ozet.senin', { n: mine, s: Math.max(1, Math.round(summary.seconds / Math.max(1, total))) })}</span>}
      <small className="muted">{names.map((n, i) => `${n}: ${summary.moves[i] ?? 0}`).join(' · ')}</small>
    </div>
  )
}
