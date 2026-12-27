import { useState } from 'react'
import { inviteToTable, loadFriends, type Friend } from './social'

const PLACE: Record<string, string> = { merkez: 'ana sayfada', okey: 'okey masasında', '101': '101 masasında', tavla: 'tavla masasında', oyunlar: 'oyun merkezinde' }

/** Masadan arkadaş çağırma: arkadaş listesi açılır, seçilen arkadaşa bildirim gider. */
export default function InviteFriends({ game, code }: { game: string; code: string }) {
  const [open, setOpen] = useState(false)
  const [friends, setFriends] = useState<Friend[] | null>(null)
  const [sent, setSent] = useState<Record<string, string>>({})
  const toggle = async () => {
    setOpen(!open)
    if (!open) { const r = await loadFriends(); setFriends(r.data?.friends.filter((f) => f.status === 'arkadas') ?? []) }
  }
  const invite = async (f: Friend) => {
    const r = await inviteToTable(f.id, game, code)
    setSent({ ...sent, [f.id]: r.error ?? 'Çağrıldı' })
  }
  return (
    <span className="mod">
      <button onClick={toggle} aria-expanded={open} title="Arkadaşını masaya çağır">👥</button>
      {open && (
        <span className="mod-menu invite-menu" role="dialog" aria-label="Arkadaşını çağır">
          <b className="invite-title">Arkadaşını çağır</b>
          {friends === null && <small className="mod-note">Yükleniyor…</small>}
          {friends?.length === 0 && <small className="mod-note">Arkadaş listen boş. Ana sayfadan davet bağlantını paylaşabilirsin.</small>}
          {friends?.map((f) => (
            <button key={f.id} onClick={() => invite(f)} disabled={Boolean(sent[f.id])}>
              {f.place ? '🟢' : '⚪'} {f.name}{f.place ? ` · ${PLACE[f.place] ?? 'çevrimiçi'}` : ''}{sent[f.id] ? ` · ${sent[f.id]}` : ''}
            </button>
          ))}
        </span>
      )}
    </span>
  )
}
