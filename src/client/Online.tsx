import { useCallback, useEffect, useRef, useState } from 'react'
import { opponentOf, type ClientMessage, type RoomView, type ServerMessage } from '../shared/room'
import AdSlot from './AdSlot'
import Board from './Board'
import Chat from './Chat'
import PlayTimer from '../okey/table/PlayTimer'
import { playerToken as chipToken } from '../okey/table/player'
import type { PlayInfo } from '../okey/shared/protocol'
import { BUBBLE_MS, recentBySeat } from '../site/chat'
import Result from './Result'
import { playerToken, save, socketUrl } from './storage'

export default function Online({ code, name, create, onExit }: { code: string; name: string; create: boolean; onExit: () => void }) {
  const [room, setRoom] = useState<RoomView | null>(null)
  const [connected, setConnected] = useState(false)
  const [error, setError] = useState('')
  const [fatal, setFatal] = useState('')
  const [copied, setCopied] = useState(false)
  const [play, setPlay] = useState<PlayInfo | null>(null)
  const [clock, setClock] = useState(() => Date.now())
  const socket = useRef<WebSocket | null>(null)
  // Sunucu saati ile tarayıcı saati arasındaki fark (milisaniye).
  const offset = useRef(0)
  const link = `${location.origin}/tavla/?oda=${code}`

  useEffect(() => {
    let stopped = false
    let retry = 0
    const connect = () => {
      const ws = new WebSocket(socketUrl(`/ws/${code}`))
      socket.current = ws
      ws.onopen = () => {
        setConnected(true)
        ws.send(JSON.stringify({ type: 'join', token: playerToken(), name, create, chips: chipToken() } satisfies ClientMessage))
      }
      ws.onmessage = (event) => {
        const message = JSON.parse(event.data) as ServerMessage
        if (message.type === 'state') {
          offset.current = message.room.now - Date.now()
          setRoom(message.room)
          setPlay(message.play ?? null)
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

  useEffect(() => {
    const timer = window.setInterval(() => setClock(Date.now()), 500)
    return () => clearInterval(timer)
  }, [])

  const game = room?.game ?? null
  const myTurn = !!room && !!game && !game.winner && game.currentPlayer === room.you

  // When the turn comes while the tab is in the background, notify the player once.
  useEffect(() => {
    if (!myTurn) return
    const normal = document.title
    const show = () => {
      if (!document.hidden) return
      document.title = '🎲 Sıra sende! · Tavla'
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        try {
          new Notification('Sıra sende 🎲', { body: 'Rakibin oynadı. Tavlaya dön.', tag: 'tavla-sira', icon: '/icon-192.png' })
        } catch { /* bazı tarayıcılar sayfadan bildirime izin vermez */ }
      }
    }
    show()
    const onVisible = () => { if (document.hidden) show(); else document.title = normal }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      document.title = normal
    }
  }, [myTurn])

  const send = useCallback((message: ClientMessage) => {
    if (socket.current?.readyState === WebSocket.OPEN) socket.current.send(JSON.stringify(message))
  }, [])

  // Sohbet balonları birkaç saniye görünür; saat yalnızca yeni mesaj varken işler.
  const lastChat = room?.messages[room.messages.length - 1]?.at ?? 0
  const [chatClock, setChatClock] = useState(() => Date.now())
  useEffect(() => {
    setChatClock(Date.now())
    if (!lastChat || Date.now() - lastChat > BUBBLE_MS) return
    const timer = setInterval(() => setChatClock(Date.now()), 1000)
    const stop = setTimeout(() => { clearInterval(timer); setChatClock(Date.now()) }, BUBBLE_MS + 200)
    return () => { clearInterval(timer); clearTimeout(stop) }
  }, [lastChat])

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
  const bubbles = recentBySeat(room.messages, Math.max(clock, chatClock))
  const current = room.game
  const seconds = room.deadline ? Math.max(0, Math.ceil((room.deadline - (clock + offset.current)) / 1000)) : null
  const myMove = connected && current.currentPlayer === you && !current.winner
  const canDouble = myMove && current.dice.length === 0 && !room.doubleOffered && !room.undoRequest &&
    (room.cube.owner === you || (room.cube.owner === 'center' && room.cube.value === 1)) && room.cube.value < 64
  const rivalDoubled = room.doubleOffered !== null && room.doubleOffered !== you
  const undoAsk = room.undoRequest !== null && room.undoRequest !== you
  const undoMine = room.undoRequest === you
  const frozen = !!room.doubleOffered || !!room.undoRequest
  const cubeOwner = room.cube.owner === 'center' ? 'ortada' : room.cube.owner === you ? 'sende' : 'rakibinde'
  const status = !connected ? 'Bağlantı koptu, yeniden bağlanılıyor…'
    : !room.online[rival] ? 'Rakibin bağlantısı koptu, geri dönmesi bekleniyor…'
    : error || (current.winner ? 'Oyun bitti' : current.currentPlayer === you ? 'Sıra sende' : `${room.names[rival]} oynuyor…`)

  return (
    <main className="stack-page play">
      <div className="sure-satiri"><PlayTimer play={play} /></div>
      <header className="scorebar">
        <div className={current.currentPlayer === you ? 'active' : ''}><i className={`checker ${you}`} /><b>{room.names[you]}</b><strong>{room.score[you]}</strong>{bubbles.get(you) && <span className="balon">{bubbles.get(you)}</span>}</div>
        <div className={current.currentPlayer === rival ? 'active' : ''}><strong>{room.score[rival]}</strong><b>{room.names[rival]}</b><i className={`checker ${rival}`} />{bubbles.get(rival) && <span className="balon">{bubbles.get(rival)}</span>}</div>
      </header>
      <p className="infobar"><span>🎲 Küp ×{room.cube.value} · {cubeOwner}</span></p>
      <p className="status" role="status">
        {status}{room.opening && !current.winner ? ` · Açılış zarı ${room.opening[0]}-${room.opening[1]}` : ''}
        {!current.winner && seconds !== null && <span className={`timer ${seconds <= 10 ? 'low' : ''}`}>⏱ {seconds} sn</span>}
      </p>

      {rivalDoubled && (
        <section className="banner center">
          <p><b>Rakip katlamayı önerdi: ×{room.cube.value * 2}</b></p>
          <p className="muted">Kabul edersen el {room.cube.value * 2} puan değerinde olur. Reddedersen {room.cube.value} puanı rakip alır.</p>
          <div className="row">
            <button className="gold" onClick={() => send({ type: 'take' })}>Kabul et</button>
            <button className="ghost" onClick={() => send({ type: 'drop' })}>Reddet</button>
          </div>
        </section>
      )}
      {room.doubleOffered === you && <p className="banner center">Katlama önerdin, rakip yanıtlıyor…</p>}
      {undoAsk && (
        <section className="banner center">
          <p><b>Rakip hamlesini geri almak istiyor</b></p>
          <div className="row">
            <button className="gold" onClick={() => send({ type: 'undo-answer', accept: true })}>Kabul et</button>
            <button className="ghost" onClick={() => send({ type: 'undo-answer', accept: false })}>Reddet</button>
          </div>
        </section>
      )}
      {undoMine && (
        <section className="banner center">
          <p>Geri alma isteği gönderildi, rakip yanıtlıyor…</p>
          <button className="ghost" onClick={() => send({ type: 'undo-answer', accept: false })}>İptal</button>
        </section>
      )}

      {current.winner && (
        <Result state={current} won={current.winner === you} resigned={room.resigned !== null}
          dropped={room.dropped !== null} droppedPoints={room.cube.value}
          waiting={room.rematch.includes(you)} rivalWants={room.rematch.includes(rival)}
          onAgain={() => send({ type: 'rematch' })} onExit={onExit} />
      )}
      <Board state={current} you={you} canPlay={connected && !frozen}
        onRoll={() => send({ type: 'roll' })} onMove={(move) => send({ type: 'move', move })} onPass={() => send({ type: 'pass' })} />

      {!current.winner && (
        <>
          <div className="row">
            {canDouble && <button className="gold" onClick={() => send({ type: 'double' })}>Katla ×{room.cube.value * 2}</button>}
            {room.canUndo && <button className="ghost" onClick={() => send({ type: 'undo' })}>↶ Geri al</button>}
          </div>
          <div className="row">
            <Chat messages={room.messages} you={you} rival={room.names[rival] ?? 'Rakip'} connected={connected} onSay={(text) => send({ type: 'say', text })} />
            <button className="ghost" onClick={() => { if (confirm('Pes etmek istediğine emin misin?')) send({ type: 'resign' }) }}>Pes et</button>
            <button className="ghost" onClick={onExit}>Masadan çık</button>
          </div>
        </>
      )}

      {current.winner && <AdSlot place="oyun" />}
    </main>
  )
}
