import { useCallback, useEffect, useState } from 'react'
import { joinPlatform } from './platform'
import { blockPlayer, loadFriends, reportPlayer, REASONS, sendRequest } from './social'
import './moderation.css'

/** Engellenen oyuncuların kimlikleri: sohbette mesajları gizlenir. Okey, 101 ve tavla masaları ortak kullanır. */
export function useBlocked(enabled: boolean) {
  const [ids, setIds] = useState<Set<string>>(new Set())
  useEffect(() => {
    if (!enabled) return
    joinPlatform().then(() => loadFriends()).then((r) => { if (r.data) setIds(new Set(r.data.blocked.map((b) => b.id))) })
  }, [enabled])
  const add = useCallback((id: string) => setIds((s) => new Set([...s, id])), [])
  return { ids, add }
}

/** Sohbetteki bir mesajın sahibine işlemler: sessize al, arkadaş ekle, engelle, şikâyet et. */
export default function ChatModeration({ name, pid, text, context, onMute, onBlocked }: {
  name: string; pid: string | null; text: string; context: string; onMute: () => void; onBlocked: (id: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [reporting, setReporting] = useState(false)
  const [reason, setReason] = useState('kufur')
  const [note, setNote] = useState('')
  const done = (message: string) => { setNote(message); setReporting(false) }

  return (
    <span className="mod">
      <button className="mod-name" onClick={() => setOpen(!open)} aria-expanded={open}>{name} ▾</button>
      {open && (
        <span className="mod-menu" role="menu">
          <button role="menuitem" onClick={() => { onMute(); setOpen(false) }}>🔇 Sessize al</button>
          {pid && <>
            <button role="menuitem" onClick={async () => { const r = await sendRequest(pid); done(r.error ?? (r.data?.status === 'arkadas' ? 'Artık arkadaşsınız.' : 'Arkadaşlık isteği gönderildi.')) }}>➕ Arkadaş ekle</button>
            <button role="menuitem" onClick={async () => {
              if (!confirm(`${name} engellensin mi? Mesajlarını görmezsin, sana istek ve davet gönderemez.`)) return
              const r = await blockPlayer(pid)
              if (r.error) done(r.error); else { onBlocked(pid); setOpen(false) }
            }}>🚫 Engelle</button>
            <button role="menuitem" onClick={() => setReporting(!reporting)}>⚠️ Şikâyet et</button>
          </>}
          {reporting && pid && (
            <span className="mod-report">
              <select value={reason} onChange={(e) => setReason(e.target.value)} aria-label="Şikâyet nedeni">
                {REASONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
              <button onClick={async () => { const r = await reportPlayer(pid, reason, context, text); done(r.error ?? 'Şikâyetin yönetime iletildi.') }}>Gönder</button>
            </span>
          )}
          {note && <small className="mod-note" role="status">{note}</small>}
        </span>
      )}
    </span>
  )
}
