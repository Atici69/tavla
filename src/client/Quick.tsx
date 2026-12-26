import { useEffect, useState } from 'react'
import { playerToken, socketUrl } from './storage'

interface Props {
  name: string
  onPaired: (code: string) => void
  onExit: () => void
}

export default function Quick({ name, onPaired, onExit }: Props) {
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let stopped = false
    let ws: WebSocket | null = null
    let retry = 0
    const connect = () => {
      ws = new WebSocket(socketUrl(`/ws/quick?name=${encodeURIComponent(name)}&token=${playerToken()}`))
      ws.onopen = () => setFailed(false)
      ws.onmessage = (event) => {
        const message = JSON.parse(event.data) as { type: string; code?: string }
        if (message.type === 'paired' && message.code) {
          stopped = true
          onPaired(message.code)
        }
      }
      ws.onclose = () => {
        if (stopped) return
        setFailed(true)
        retry = window.setTimeout(connect, 2000)
      }
    }
    connect()
    return () => {
      stopped = true
      clearTimeout(retry)
      ws?.close()
    }
  }, [name, onPaired])

  return (
    <main className="panel center">
      <h2>⚡ Rastgele rakip</h2>
      {failed
        ? <p>Bağlantı kurulamadı, yeniden deneniyor…</p>
        : <p><span className="spin" aria-hidden /> Rakip aranıyor…</p>}
      <p className="muted">Uygun biri gelince oyun kendiliğinden başlar.</p>
      <button className="ghost" onClick={onExit}>Vazgeç</button>
    </main>
  )
}
