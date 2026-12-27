import { useEffect, useState } from 'react'
import { CHAT_MAX_LENGTH, QUICK_CHAT, type ChatMessage } from '../shared/room'
import { QUICK_EMOJI } from '../site/chat'
import type { BackgammonPlayer } from '../shared/engine'

interface Props {
  messages: ChatMessage[]
  you: BackgammonPlayer
  rival: string
  connected: boolean
  onSay: (text: string) => void
}

export default function Chat({ messages, you, rival, connected, onSay }: Props) {
  const [open, setOpen] = useState(false)
  const [muted, setMuted] = useState(false)
  const [text, setText] = useState('')
  const [seen, setSeen] = useState(0)
  const last = messages[messages.length - 1]?.id ?? 0
  const unread = muted ? 0 : messages.filter((m) => m.id > seen && m.seat !== you).length
  useEffect(() => { if (open) setSeen(last) }, [open, last])

  return (
    <>
      <button className="ghost" onClick={() => setOpen(!open)}>💬 Sohbet{unread > 0 && <em className="badge">{unread}</em>}</button>
      {open && (
        <aside className="chat" aria-label="Sohbet">
          <div className="chat-head">
            <b>Sohbet</b>
            <button className="ghost chip" onClick={() => setMuted(!muted)}>{muted ? 'Sesi aç' : 'Rakibi sessize al'}</button>
            <button className="ghost chip" onClick={() => setOpen(false)} aria-label="Kapat">✕</button>
          </div>
          <div className="messages" aria-live="polite">
            {messages.filter((m) => !muted || m.seat === you).map((m) => (
              <span key={m.id} className={`bubble ${m.seat === you ? 'mine' : ''}`}>
                <b>{m.seat === you ? 'Sen' : rival}</b> {m.text}
              </span>
            ))}
          </div>
          <div className="quick">
            {QUICK_CHAT.map((q) => <button key={q} className="ghost chip" disabled={!connected} onClick={() => onSay(q)}>{q}</button>)}
          </div>
          <div className="quick emoji">
            {QUICK_EMOJI.map((q) => <button key={q} className="ghost chip" disabled={!connected} onClick={() => onSay(q)} aria-label={`${q} gönder`}>{q}</button>)}
          </div>
          <form onSubmit={(e) => { e.preventDefault(); if (text.trim() && connected) { onSay(text); setText('') } }}>
            <input value={text} maxLength={CHAT_MAX_LENGTH} onChange={(e) => setText(e.target.value)} placeholder="Mesaj yaz…" />
            <button className="gold" disabled={!connected}>Gönder</button>
          </form>
        </aside>
      )}
    </>
  )
}
