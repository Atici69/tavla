import { useEffect, useState } from 'react'
import { t as tx } from '../i18n'
import { CHAT_MAX_LENGTH, QUICK_CHAT, type ChatMessage } from '../shared/room'
import { QUICK_EMOJI } from '../site/chat'
import type { BackgammonPlayer } from '../shared/engine'
import ChatModeration, { useBlocked } from '../site/ChatModeration'
import { joinPlatform } from '../site/platform'

interface Props {
  messages: ChatMessage[]
  you: BackgammonPlayer
  rival: string
  connected: boolean
  onSay: (text: string) => void
  /** Rakibin herkese açık Tavla kimliği; ortak oyuncu kimliğine çevrilip engelleme ve şikâyette kullanılır. */
  rivalId?: string | null
  /** Masa kodu (şikâyetin bağlamı). */
  code?: string
}

export default function Chat({ messages, you, rival, connected, onSay, rivalId = null, code = '' }: Props) {
  const [open, setOpen] = useState(false)
  const [muted, setMuted] = useState(false)
  const [text, setText] = useState('')
  const [seen, setSeen] = useState(0)
  const last = messages[messages.length - 1]?.id ?? 0
  useEffect(() => { if (open) setSeen(last) }, [open, last])
  const [rivalPid, setRivalPid] = useState<string | null>(null)
  useEffect(() => {
    setRivalPid(null)
    if (!rivalId) return
    let alive = true
    joinPlatform().then(() => fetch(`/api/platform/tavla-oyuncu?id=${rivalId}`, { credentials: 'same-origin' }))
      .then((r) => (r.ok ? r.json() as Promise<{ id: string }> : null)).then((d) => { if (alive) setRivalPid(d?.id ?? null) }).catch(() => undefined)
    return () => { alive = false }
  }, [rivalId])
  const blocked = useBlocked(Boolean(rivalId))
  const hidden = muted || (rivalPid !== null && blocked.ids.has(rivalPid))
  const unread = hidden ? 0 : messages.filter((m) => m.id > seen && m.seat !== you).length

  return (
    <>
      <button className="ghost" onClick={() => setOpen(!open)}>💬 {tx('tv.sohbet')}{unread > 0 && <em className="badge">{unread}</em>}</button>
      {open && (
        <aside className="chat" aria-label={tx('tv.sohbet')}>
          <div className="chat-head">
            <b>{tx('tv.sohbet')}</b>
            <button className="ghost chip" onClick={() => setMuted(!muted)}>{muted ? tx('tv.sesiAc') : tx('tv.sessizeAl')}</button>
            <button className="ghost chip" onClick={() => setOpen(false)} aria-label={tx('tv.kapat')}>✕</button>
          </div>
          <div className="messages" aria-live="polite">
            {messages.filter((m) => !hidden || m.seat === you).map((m) => (
              <span key={m.id} className={`bubble ${m.seat === you ? 'mine' : ''}`}>
                {m.seat === you ? <b>{tx('tv.senAd')}</b> : <ChatModeration name={rival} pid={rivalPid} text={m.text} context={`tavla:${code}`} onMute={() => setMuted(true)} onBlocked={blocked.add} />} {m.text}
              </span>
            ))}
            {rivalPid !== null && blocked.ids.has(rivalPid) && <small className="muted">{tx('tv.engelledin')}</small>}
          </div>
          <div className="quick">
            {QUICK_CHAT.map((q) => <button key={q} className="ghost chip" disabled={!connected} onClick={() => onSay(q)}>{q}</button>)}
          </div>
          <div className="quick emoji">
            {QUICK_EMOJI.map((q) => <button key={q} className="ghost chip" disabled={!connected} onClick={() => onSay(q)} aria-label={tx('tv.gonderEtiket', { q })}>{q}</button>)}
          </div>
          <form onSubmit={(e) => { e.preventDefault(); if (text.trim() && connected) { onSay(text); setText('') } }}>
            <input value={text} maxLength={CHAT_MAX_LENGTH} onChange={(e) => setText(e.target.value)} placeholder={tx('tv.mesaj')} />
            <button className="gold" disabled={!connected}>{tx('tv.gonder')}</button>
          </form>
        </aside>
      )}
    </>
  )
}
