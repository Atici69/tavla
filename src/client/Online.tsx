import { useCallback, useEffect, useRef, useState } from 'react'
import { opponentOf, TURN_MS, type ClientMessage, type RoomView, type ServerMessage } from '../shared/room'
import type { BackgammonPlayer } from '../shared/engine'
import AdSlot from './AdSlot'
import Board from './Board'
import Chat from './Chat'
import PlayTimer from '../okey/table/PlayTimer'
import { playerToken as chipToken } from '../okey/table/player'
import type { PlayInfo } from '../okey/shared/protocol'
import { BUBBLE_MS, recentBySeat } from '../site/chat'
import Result from './Result'
import { PING_EVERY_MS, PONG_WAIT_MS, retryDelay } from './connection'
import { addFriend, isFriend, pipCount } from './social'
import { playSound } from './sound'
import { playerToken, save, socketUrl } from './storage'

function TimerRing({ seconds }: { seconds: number }) {
  const r = 17
  const length = 2 * Math.PI * r
  const left = Math.max(0, Math.min(1, seconds / (TURN_MS / 1000)))
  return (
    <span className={`sure-halkasi${seconds <= 10 ? ' az' : ''}`} role="timer" aria-label={`${seconds} saniye kaldı`}>
      <svg viewBox="0 0 40 40" aria-hidden><circle className="iz" cx="20" cy="20" r={r} /><circle className="dolu" cx="20" cy="20" r={r} strokeDasharray={length} strokeDashoffset={length * (1 - left)} /></svg>
      {seconds}
    </span>
  )
}

interface StripProps {
  seat: BackgammonPlayer
  name: string
  score: number
  pips: number
  online: boolean
  turn: boolean
  seconds: number | null
  bubble?: string
  place: 'ust-oyuncu' | 'alt-oyuncu'
  you?: boolean
}

function PlayerStrip({ seat, name, score, pips, online, turn, seconds, bubble, place, you }: StripProps) {
  return (
    <div className={`oyuncu-seridi ${place}${turn ? ' sira' : ''}`}>
      <span className={`avatar kucuk${you ? '' : ' rakip'}`} aria-hidden>{(name.trim()[0] ?? '?').toLocaleUpperCase('tr-TR')}</span>
      <div className="bilgi">
        <b>{name}{you ? ' (sen)' : ''}</b>
        <small><i className={`checker mini ${seat}`} /> {pips} pip{!online && ' · bağlantı yok'}</small>
      </div>
      {turn && seconds !== null ? <TimerRing seconds={seconds} /> : <span className={`durum-nokta${online ? '' : ' yok'}`} aria-label={online ? 'Çevrim içi' : 'Bağlantısı yok'} />}
      <span className="skor" aria-label={`Skor ${score}`}>{score}</span>
      {bubble && <span className="balon">{bubble}</span>}
    </div>
  )
}

export default function Online({ code, name, create, onExit, onSettings }: { code: string; name: string; create: boolean; onExit: () => void; onSettings: () => void }) {
  const [room, setRoom] = useState<RoomView | null>(null)
  const [connected, setConnected] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [error, setError] = useState('')
  const [fatal, setFatal] = useState<{ message: string; replaced: boolean } | null>(null)
  const [copied, setCopied] = useState(false)
  const [menu, setMenu] = useState(false)
  const [friendAdded, setFriendAdded] = useState(false)
  const [play, setPlay] = useState<PlayInfo | null>(null)
  const [clock, setClock] = useState(() => Date.now())
  const [session, setSession] = useState(0)
  const socket = useRef<WebSocket | null>(null)
  // Sunucu saati ile tarayıcı saati arasındaki fark (milisaniye).
  const offset = useRef(0)
  const link = `${location.origin}/tavla/?oda=${code}`

  useEffect(() => {
    let stopped = false
    let retry = 0
    let tries = 0
    let ping = 0
    let pongTimer = 0
    const connect = () => {
      clearTimeout(retry)
      const ws = new WebSocket(socketUrl(`/ws/${code}`))
      socket.current = ws
      ws.onopen = () => {
        tries = 0
        setAttempt(0)
        setConnected(true)
        ws.send(JSON.stringify({ type: 'join', token: playerToken(), name, create, chips: chipToken() } satisfies ClientMessage))
        // Telefonlarda sessizce ölen bağlantıyı fark etmek için düzenli canlılık sinyali.
        clearInterval(ping)
        ping = window.setInterval(() => {
          if (ws.readyState !== WebSocket.OPEN) return
          ws.send('ping')
          clearTimeout(pongTimer)
          pongTimer = window.setTimeout(() => ws.close(), PONG_WAIT_MS)
        }, PING_EVERY_MS)
      }
      ws.onmessage = (event) => {
        clearTimeout(pongTimer)
        if (event.data === 'pong') return
        let message: ServerMessage
        try { message = JSON.parse(event.data as string) as ServerMessage } catch { return }
        if (message.type === 'state') {
          offset.current = message.room.now - Date.now()
          setRoom(message.room)
          setPlay(message.play ?? null)
          save('tavla-room', code)
          setError('')
          history.replaceState(null, '', `/tavla/?oda=${code}`)
        } else if (message.fatal) {
          stopped = true
          setFatal({ message: message.message, replaced: message.reason === 'replaced' })
        } else setError(message.message)
      }
      ws.onclose = () => {
        clearInterval(ping)
        clearTimeout(pongTimer)
        if (socket.current === ws) setConnected(false)
        if (stopped) return
        tries += 1
        setAttempt(tries)
        retry = window.setTimeout(connect, retryDelay(tries - 1))
      }
    }
    connect()
    // Telefon arka plandan dönünce ya da internet gelince beklemeden yeniden bağlan.
    const wake = () => {
      if (stopped || document.hidden) return
      const ws = socket.current
      if (!ws || ws.readyState === WebSocket.CLOSED || ws.readyState === WebSocket.CLOSING) connect()
      else if (ws.readyState === WebSocket.OPEN) ws.send('ping')
    }
    document.addEventListener('visibilitychange', wake)
    window.addEventListener('online', wake)
    return () => {
      stopped = true
      clearTimeout(retry)
      clearInterval(ping)
      clearTimeout(pongTimer)
      document.removeEventListener('visibilitychange', wake)
      window.removeEventListener('online', wake)
      socket.current?.close()
    }
  }, [code, name, create, session])

  useEffect(() => {
    const timer = window.setInterval(() => setClock(Date.now()), 500)
    return () => clearInterval(timer)
  }, [])

  const game = room?.game ?? null
  const myTurn = !!room && !!game && !game.winner && game.currentPlayer === room.you

  // Sıra gelince kısa ses; sekme arka plandaysa başlık ve (izin varsa) bildirim.
  useEffect(() => {
    if (!myTurn) return
    playSound('turn')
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

  if (fatal) {
    return (
      <main className="stack-page">
        <section className="panel center">
          <h2>{fatal.message}</h2>
          {fatal.replaced && <p className="muted">Aynı masa iki pencerede açılamaz. İstersen oyuna bu pencereden devam et.</p>}
          <div className="row">
            {fatal.replaced && <button className="gold" onClick={() => { setFatal(null); setSession((n) => n + 1) }}>Bu pencerede devam et</button>}
            <button className={fatal.replaced ? 'ghost' : 'gold'} onClick={onExit}>Lobiye dön</button>
          </div>
        </section>
      </main>
    )
  }
  if (!room) {
    return (
      <main className="stack-page">
        <section className="panel center" role="status">
          <p><span className="spin" aria-hidden /> {attempt > 0 ? `Masaya bağlanılamadı, yeniden deneniyor (${attempt}. deneme)…` : 'Masaya bağlanılıyor…'}</p>
          <button className="ghost" onClick={onExit}>Vazgeç</button>
        </section>
      </main>
    )
  }

  if (!room.game) {
    return (
      <main className="stack-page">
        <section className="panel center">
          <h2>Masan hazır</h2>
          <p>Bu linki arkadaşına gönder. Açtığı anda oyun başlar.</p>
          <code className="link">{link}</code>
          <div className="row">
            <a className="gold whatsapp" href={`https://wa.me/?text=${encodeURIComponent(`Gel tavla atalım! ${link}`)}`} target="_blank" rel="noreferrer">WhatsApp'tan gönder</a>
            <button className="ghost" onClick={() => navigator.clipboard?.writeText(link).then(() => setCopied(true))}>{copied ? 'Kopyalandı ✓' : 'Linki kopyala'}</button>
          </div>
          <p className="muted" role="status"><span className="spin" aria-hidden /> Rakip bekleniyor… Masa kodu: <b>{code}</b></p>
          <button className="ghost" onClick={onExit}>Vazgeç</button>
        </section>
        <AdSlot place="lobi" />
      </main>
    )
  }

  const you = room.you
  const rival = opponentOf(you)
  const rivalName = room.names[rival] ?? 'Rakip'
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
  const cubeOwner = room.cube.owner === 'center' ? 'ortada' : room.cube.owner === you ? 'sende' : 'rakipte'
  const rivalId = room.ids?.[rival] ?? null
  const trail = room.lastTurn && room.lastTurn.by === rival && current.currentPlayer === you ? room.lastTurn.moves : []
  const rivalPassed = room.lastTurn?.by === rival && room.lastTurn.moves.length === 0 && current.currentPlayer === you && !current.winner
  const statusLine = error || (current.winner ? 'Oyun bitti'
    : room.opening && current.currentPlayer === you ? `Açılış zarı ${room.opening[0]}-${room.opening[1]}: ilk sen oynuyorsun`
    : rivalPassed ? `${rivalName} oynayamadı, sıra sende`
    : current.currentPlayer === you ? (current.dice.length ? 'Sıra sende: pulunu seç' : 'Sıra sende: zar at') : `${rivalName} oynuyor…`)

  return (
    <main className="play">
      <div className="masa-ust">
        <button className="ikon-dugme" onClick={() => setMenu(true)} aria-label="Masa menüsü">☰</button>
        <div className="bosluk"><PlayTimer play={play} /></div>
        <span className="kup" title="Katlama küpü"><b>×{room.cube.value}</b>{cubeOwner}</span>
      </div>

      <PlayerStrip place="ust-oyuncu" seat={rival} name={rivalName} score={room.score[rival]} online={room.online[rival]}
        pips={pipCount(current.points, current.bar[rival], rival)} turn={current.currentPlayer === rival && !current.winner}
        seconds={seconds} bubble={bubbles.get(rival)} />

      {!connected && <p className="baglanti-uyari" role="alert"><span className="spin" aria-hidden />Bağlantı koptu, yeniden bağlanılıyor{attempt > 1 ? ` (${attempt}. deneme)` : ''}…</p>}
      {connected && !room.online[rival] && !current.winner && (
        <p className="baglanti-uyari rakip" role="status">{rivalName} bağlantısını kaybetti. Süresi dolarsa hamlesini bilgisayar oynar.</p>
      )}
      {rivalDoubled && (
        <section className="bildirim" role="alertdialog" aria-label="Katlama önerisi">
          <span>{rivalName} katlamayı önerdi: ×{room.cube.value * 2}</span>
          <small className="muted">Kabul edersen el {room.cube.value * 2} puan değerinde olur. Reddedersen {room.cube.value} puanı rakip alır.</small>
          <div className="row">
            <button className="gold" onClick={() => send({ type: 'take' })}>Kabul et</button>
            <button className="ghost" onClick={() => send({ type: 'drop' })}>Reddet</button>
          </div>
        </section>
      )}
      {room.doubleOffered === you && <p className="bildirim" role="status">Katlama önerdin, rakip yanıtlıyor…</p>}
      {undoAsk && (
        <section className="bildirim" role="alertdialog" aria-label="Geri alma isteği">
          <span>{rivalName} hamlesini geri almak istiyor</span>
          <div className="row">
            <button className="gold" onClick={() => send({ type: 'undo-answer', accept: true })}>Kabul et</button>
            <button className="ghost" onClick={() => send({ type: 'undo-answer', accept: false })}>Reddet</button>
          </div>
        </section>
      )}
      {undoMine && (
        <section className="bildirim" role="status">
          <span>Geri alma isteği gönderildi, rakip yanıtlıyor…</span>
          <button className="ghost" onClick={() => send({ type: 'undo-answer', accept: false })}>İsteği iptal et</button>
        </section>
      )}

      <Board state={current} you={you} canPlay={connected && !frozen} lastMoves={trail}
        diceNote={room.opening && current.dice.length === 2 && current.dice[0] === room.opening[0] ? 'Açılış zarı' : undefined}
        onRoll={() => send({ type: 'roll' })} onMove={(move) => send({ type: 'move', move })} onPass={() => send({ type: 'pass' })} />

      <PlayerStrip place="alt-oyuncu" seat={you} name={room.names[you] ?? 'Sen'} score={room.score[you]} online={connected} you
        pips={pipCount(current.points, current.bar[you], you)} turn={current.currentPlayer === you && !current.winner}
        seconds={seconds} bubble={bubbles.get(you)} />

      <div className="yan-alan">
        <p className="status" role="status">{statusLine}</p>
        {!current.winner && (
          <div className="eylem-cubugu">
            {canDouble && <button className="gold" onClick={() => send({ type: 'double' })}>Katla ×{room.cube.value * 2}</button>}
            {room.canUndo && <button className="ghost" onClick={() => send({ type: 'undo' })}>↶ Geri al</button>}
            <Chat messages={room.messages} you={you} rival={rivalName} connected={connected} onSay={(text) => send({ type: 'say', text })} />
          </div>
        )}
      </div>

      {current.winner && (
        <Result state={current} won={current.winner === you} resigned={room.resigned !== null}
          dropped={room.dropped !== null} droppedPoints={room.cube.value} cube={room.cube.value}
          waiting={room.rematch.includes(you)} rivalWants={room.rematch.includes(rival)} rivalGone={!room.online[rival]}
          score={{ you: room.score[you], rival: room.score[rival], youName: 'Sen', rivalName }}
          onAgain={() => send({ type: 'rematch' })} onExit={onExit}
          extra={<>
            {rivalId && !isFriend(rivalId) && !friendAdded && <button className="ghost chip" onClick={() => { addFriend(rivalId, rivalName); setFriendAdded(true) }}>+ {rivalName} arkadaş ekle</button>}
            {friendAdded && <p className="muted">{rivalName} arkadaş listene eklendi.</p>}
            <AdSlot place="oyun" />
          </>} />
      )}

      {menu && (
        <div className="perde" onClick={() => setMenu(false)}>
          <section className="sayfa-alt" role="dialog" aria-modal="true" aria-label="Masa menüsü" onClick={(e) => e.stopPropagation()}>
            <div className="bolum-basligi"><h2>Masa {code}</h2><button className="ikon-dugme" onClick={() => setMenu(false)} aria-label="Kapat">✕</button></div>
            <div className="menu-listesi">
              <button className="ghost" onClick={() => { setMenu(false); onSettings() }}>⚙ Ayarlar (ses, animasyon, tema)</button>
              <button className="ghost" onClick={() => navigator.clipboard?.writeText(link).then(() => setCopied(true))}>🔗 {copied ? 'Link kopyalandı' : 'Masa linkini kopyala'}</button>
              {!current.winner && <button className="ghost" onClick={() => { if (confirm('Pes etmek istediğine emin misin? Rakip bu eli kazanır.')) { send({ type: 'resign' }); setMenu(false) } }}>🏳 Pes et</button>}
              <button className="ghost" onClick={onExit}>🚪 Masadan çık</button>
            </div>
          </section>
        </div>
      )}
    </main>
  )
}
