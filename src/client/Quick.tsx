import { useEffect, useState } from 'react'
import { playerToken, socketUrl } from './storage'

interface Props {
  name: string
  onPaired: (code: string) => void
  onExit: () => void
  /** Uzun beklemede bilgisayara karşı başlamak için. */
  onBot: () => void
}

const OFFER_BOT_MS = 20_000

export default function Quick({ name, onPaired, onExit, onBot }: Props) {
  const [failed, setFailed] = useState(false)
  const [stopped, setStopped] = useState('')
  const [waited, setWaited] = useState(0)

  useEffect(() => {
    let done = false
    let ws: WebSocket | null = null
    let retry = 0
    let attempt = 0
    const connect = () => {
      ws = new WebSocket(socketUrl(`/ws/quick?name=${encodeURIComponent(name)}&token=${playerToken()}`))
      ws.onopen = () => { setFailed(false); attempt = 0 }
      ws.onmessage = (event) => {
        let message: { type: string; code?: string; message?: string }
        try { message = JSON.parse(event.data as string) } catch { return }
        if (message.type === 'paired' && message.code) {
          done = true
          onPaired(message.code)
        } else if (message.type === 'error' && message.message) {
          // Başka sekmede aranıyorsa bu sekme durur, iki sekme birbirini kuyruktan atmaz.
          done = true
          setStopped(message.message)
        }
      }
      ws.onclose = () => {
        if (done) return
        setFailed(true)
        attempt += 1
        retry = window.setTimeout(connect, Math.min(10_000, 1000 * 2 ** Math.min(attempt, 4)))
      }
    }
    connect()
    const started = Date.now()
    const tick = window.setInterval(() => setWaited(Date.now() - started), 1000)
    return () => {
      done = true
      clearTimeout(retry)
      clearInterval(tick)
      ws?.close()
    }
  }, [name, onPaired])

  const seconds = Math.floor(waited / 1000)
  return (
    <main className="stack-page">
      <section className="panel center">
        <h2>Rakip aranıyor</h2>
        {stopped
          ? <p>{stopped}</p>
          : failed
            ? <p role="status">Bağlantı kurulamadı, yeniden deneniyor…</p>
            : <p role="status"><span className="spin" aria-hidden /> {seconds} saniyedir aranıyor</p>}
        <p className="muted">Uygun biri gelince oyun kendiliğinden başlar. Bu sırada sayfayı açık tut.</p>
        {waited >= OFFER_BOT_MS && !stopped && (
          <div className="bildirim">
            <span>Şu an az oyuncu var. İstersen aramayı bırakıp bilgisayara karşı oyna.</span>
            <button className="gold" onClick={onBot}>Bilgisayara karşı oyna</button>
          </div>
        )}
        <button className="ghost" onClick={onExit}>Vazgeç</button>
      </section>
    </main>
  )
}
