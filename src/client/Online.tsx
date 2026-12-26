import { useCallback, useEffect, useRef, useState } from 'react'
import { opponentOf, type ClientMessage, type RoomView, type ServerMessage } from '../shared/room'
import AdSlot from './AdSlot'
import Board from './Board'
import Result from './Result'
import { playerToken, save } from './storage'

export default function Online({ code, name, create, onExit }: { code: string; name: string; create: boolean; onExit: () => void }) {
  const [room, setRoom] = useState<RoomView | null>(null)
  const [connected, setConnected] = useState(false)
  const [error, setError] = useState('')
  const [fatal, setFatal] = useState('')
  const [copied, setCopied] = useState(false)
  const socket = useRef<WebSocket | null>(null)
  const link = `${location.origin}/?oda=${code}`

  useEffect(() => {
    let stopped = false
    let retry = 0
    const connect = () => {
      const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws/${code}`)
      socket.current = ws
      ws.onopen = () => {
        setConnected(true)
        ws.send(JSON.stringify({ type: 'join', token: playerToken(), name, create } satisfies ClientMessage))
      }
      ws.onmessage = (event) => {
        const message = JSON.parse(event.data) as ServerMessage
        if (message.type === 'state') {
          setRoom(message.room)
          save('tavla-room', code)
          setError('')
          history.replaceState(null, '', `/?oda=${code}`)
        } else if (message.fatal) {
          stopped = true
          setFatal(message.message)
        } else setError(message.message)
      }
      ws.onclose = () => {
        setConnected(false)
        if (!stopped) retry = window.setTimeout(connect, 1500)
      }
    }
    connect()
    // Phones drop idle sockets silently; reconnect as soon as the tab is visible again.
    const wake = () => { if (!document.hidden && socket.current?.readyState === WebSocket.CLOSED) { clearTimeout(retry); connect() } }
    document.addEventListener('visibilitychange', wake)
    return () => {
      stopped = true
      clearTimeout(retry)
      document.removeEventListener('visibilitychange', wake)
      socket.current?.close()
    }
  }, [code, name, create])

  const send = useCallback((message: ClientMessage) => {
    if (socket.current?.readyState === WebSocket.OPEN) socket.current.send(JSON.stringify(message))
  }, [])

  if (fatal) return <main className="panel center"><h2>{fatal}</h2><button className="gold" onClick={onExit}>Ana sayfaya dön</button></main>
  if (!room) return <main className="panel center"><p>Masaya bağlanılıyor…</p><button className="ghost" onClick={onExit}>Vazgeç</button></main>

  if (!room.game) {
    return (
      <main className="stack-page">
        <section className="panel center">
          <h2>Masan hazır 🎉</h2>
          <p>Bu linki arkadaşına gönder. Açtığı anda oyun başlar.</p>
          <code className="link">{link}</code>
          <div className="row">
            <a className="gold whatsapp" href={`https://wa.me/?text=${encodeURIComponent(`Gel tavla atalım! ${link}`)}`} target="_blank" rel="noreferrer">WhatsApp'tan gönder</a>
            <button className="ghost" onClick={() => navigator.clipboard?.writeText(link).then(() => setCopied(true))}>{copied ? 'Kopyalandı ✓' : 'Linki kopyala'}</button>
          </div>
          <p className="muted">Rakip bekleniyor…</p>
          <button className="ghost" onClick={onExit}>Vazgeç</button>
        </section>
        <AdSlot place="lobi" />
      </main>
    )
  }

  const you = room.you
  const rival = opponentOf(you)
  const game = room.game
  const status = !connected ? 'Bağlantı koptu, yeniden bağlanılıyor…'
    : !room.online[rival] ? 'Rakibin bağlantısı koptu, geri dönmesi bekleniyor…'
    : error || (game.winner ? 'Oyun bitti' : game.currentPlayer === you ? 'Sıra sende' : `${room.names[rival]} oynuyor…`)

  return (
    <main className="stack-page">
      <header className="scorebar">
        <div className={game.currentPlayer === you ? 'active' : ''}><i className={`checker ${you}`} /><b>{room.names[you]}</b><strong>{room.score[you]}</strong></div>
        <div className={game.currentPlayer === rival ? 'active' : ''}><strong>{room.score[rival]}</strong><b>{room.names[rival]}</b><i className={`checker ${rival}`} /></div>
      </header>
      <p className="status" role="status">{status}{room.opening && !game.winner ? ` · Açılış zarı ${room.opening[0]}-${room.opening[1]}` : ''}</p>
      {game.winner && (
        <Result state={game} won={game.winner === you} resigned={room.resigned !== null}
          waiting={room.rematch.includes(you)} rivalWants={room.rematch.includes(rival)}
          onAgain={() => send({ type: 'rematch' })} onExit={onExit} />
      )}
      <Board state={game} you={you} canPlay={connected}
        onRoll={() => send({ type: 'roll' })} onMove={(move) => send({ type: 'move', move })} onPass={() => send({ type: 'pass' })} />
      {!game.winner && (
        <div className="row">
          <button className="ghost" onClick={() => { if (confirm('Pes etmek istediğine emin misin?')) send({ type: 'resign' }) }}>Pes et</button>
          <button className="ghost" onClick={onExit}>Masadan çık</button>
        </div>
      )}
      <AdSlot place="oyun" />
    </main>
  )
}
