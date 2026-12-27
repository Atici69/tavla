import { useCallback, useEffect, useState } from 'react'
import { joinPlatform } from './platform'
import {
  acceptRequest, inviteLink, loadFriends, loadNotes, markNotesSeen, ping, removeFriend, tableLink, unblockPlayer, acceptInviteCode,
  type FriendsData, type Note,
} from './social'

const GAME_NAMES: Record<string, string> = { okey: 'Okey', '101': '101', tavla: 'Tavla', domino: 'Domino', kizma: 'Kızma Birader', emlak: 'Emlak Ustası', satranc: 'Satranç', dama: 'Dama', dorttas: 'Dört Taş', reversi: 'Reversi' }
const PLACE: Record<string, string> = { merkez: 'Ana sayfada', okey: 'Okey oynuyor', '101': '101 oynuyor', tavla: 'Tavla oynuyor', oyunlar: 'Oyun merkezinde' }

/** Sayfa açıkken dakikada bir çevrimiçi sinyali gönderir. */
export function usePresence(place: 'merkez' | 'okey' | '101' | 'tavla' | 'oyunlar') {
  useEffect(() => {
    let stop = false
    const beat = () => { if (!stop && document.visibilityState === 'visible') ping(place) }
    joinPlatform().then(beat)
    const timer = window.setInterval(beat, 60_000)
    return () => { stop = true; window.clearInterval(timer) }
  }, [place])
}

function noteText(n: Note) {
  if (n.kind === 'arkadas-istegi') return `${n.data.name} seni arkadaş olarak eklemek istiyor.`
  if (n.kind === 'arkadas-kabul') return `${n.data.name} ile artık arkadaşsınız.`
  if (n.kind === 'turnuva-mac') return `${n.data.name} turnuvasında sıradaki maçın hazır. 15 dakika içinde masaya gel.`
  if (n.kind === 'turnuva-bitti') return `${n.data.name} turnuvası bitti. Şampiyon: ${n.data.champion}.`
  return `${n.data.name} seni ${GAME_NAMES[n.data.game] ?? 'bir oyun'} masasına çağırıyor.`
}

/** Bildirim merkezi: arkadaşlık istekleri, kabuller ve masa davetleri. */
export function NotesBell() {
  const [open, setOpen] = useState(false)
  const [notes, setNotes] = useState<{ list: Note[]; unseen: number }>({ list: [], unseen: 0 })
  const refresh = useCallback(() => joinPlatform().then(() => loadNotes()).then((r) => { if (r.data) setNotes(r.data) }), [])
  useEffect(() => {
    refresh()
    const timer = window.setInterval(refresh, 60_000)
    return () => window.clearInterval(timer)
  }, [refresh])
  const toggle = () => {
    setOpen(!open)
    if (!open && notes.unseen) { markNotesSeen(); setNotes({ ...notes, unseen: 0 }) }
  }
  return (
    <div className="bell">
      <button className="bell-btn" onClick={toggle} aria-label={`Bildirimler${notes.unseen ? `, ${notes.unseen} yeni` : ''}`} aria-expanded={open}>
        🔔{notes.unseen > 0 && <em>{notes.unseen}</em>}
      </button>
      {open && (
        <div className="bell-list" role="dialog" aria-label="Bildirimler">
          {notes.list.length === 0 && <p className="muted small">Henüz bildirimin yok.</p>}
          {notes.list.slice(0, 20).map((n) => (
            <div key={n.id} className={`bell-item ${n.seen ? '' : 'new'}`}>
              <span>{noteText(n)}</span>
              {(n.kind === 'masa-daveti' || n.kind === 'turnuva-mac') && <a className="pcard-btn primary" href={n.kind === 'turnuva-mac' ? `${tableLink(n.data.game, n.data.code)}&oyuncu=2` : tableLink(n.data.game, n.data.code)}>Masaya git</a>}
              {n.kind === 'turnuva-bitti' && <a className="pcard-btn" href={`/oyunlar/?bolum=turnuva&t=${n.data.tid}`}>Tabloyu gör</a>}
              {n.kind === 'arkadas-istegi' && <a className="pcard-btn" href="#arkadaslar">Yanıtla</a>}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

/** Arkadaşlar: davet bağlantısı, gelen istekler, çevrimiçi durum, engellenenler. */
export default function FriendsPanel() {
  const [data, setData] = useState<FriendsData | null>(null)
  const [message, setMessage] = useState('')
  const refresh = useCallback(() => loadFriends().then((r) => { if (r.data) setData(r.data); else if (r.error) setMessage(r.error) }), [])

  useEffect(() => {
    joinPlatform().then(async () => {
      // Davet bağlantısıyla gelindiyse arkadaşlık kurulur ve adres temizlenir.
      const code = new URLSearchParams(location.search).get('davet')
      if (code) {
        const r = await acceptInviteCode(code)
        setMessage(r.data ? `${r.data.name} ile artık arkadaşsınız.` : r.error ?? '')
        history.replaceState(null, '', location.pathname + location.hash)
      }
      refresh()
    })
    const timer = window.setInterval(refresh, 60_000)
    return () => window.clearInterval(timer)
  }, [refresh])

  const act = async (run: () => Promise<{ error?: string }>, done: string) => {
    const r = await run()
    setMessage(r.error ?? done)
    refresh()
  }
  const share = async () => {
    if (!data) return
    const link = inviteLink(data.invite)
    const text = `Ultra Oyun'da benimle Okey, 101 ve Tavla oyna: ${link}`
    if (navigator.share) { navigator.share({ text }).catch(() => undefined); return }
    await navigator.clipboard?.writeText(link).catch(() => undefined)
    setMessage('Davet bağlantın kopyalandı.')
  }

  if (!data) return <div className="pcard muted">{message || 'Arkadaşların yükleniyor…'}</div>
  const incoming = data.friends.filter((f) => f.status === 'bekliyor' && f.incoming)
  const outgoing = data.friends.filter((f) => f.status === 'bekliyor' && !f.incoming)
  const friends = data.friends.filter((f) => f.status === 'arkadas').sort((a, b) => Number(Boolean(b.place)) - Number(Boolean(a.place)))

  return (
    <div className="pcard friends">
      <div className="friends-invite">
        <p>Arkadaşına davet bağlantını gönder; açınca arkadaş listene eklenir.</p>
        <button className="pcard-btn primary" onClick={share}>Davet bağlantısı gönder</button>
      </div>
      {message && <p className="friends-msg" role="status">{message}</p>}

      {incoming.length > 0 && <>
        <h3>Gelen istekler</h3>
        <ul className="friends-list">
          {incoming.map((f) => (
            <li key={f.id}>
              <span className="pcard-avatar sm">{f.avatar || f.name.slice(0, 1)}</span><b>{f.name}</b>
              <button className="pcard-btn primary" onClick={() => act(() => acceptRequest(f.id), `${f.name} ile arkadaş oldunuz.`)}>Kabul et</button>
              <button className="pcard-btn" onClick={() => act(() => removeFriend(f.id), 'İstek reddedildi.')}>Reddet</button>
            </li>
          ))}
        </ul>
      </>}

      <h3>Arkadaşlarım ({friends.length})</h3>
      {friends.length === 0 && <p className="muted small">Henüz arkadaşın yok. Davet bağlantını paylaş ya da masada tanıştığın oyuncuyu ekle.</p>}
      <ul className="friends-list">
        {friends.map((f) => (
          <li key={f.id}>
            <span className={`pcard-avatar sm ${f.place ? 'online' : ''}`}>{f.avatar || f.name.slice(0, 1)}</span>
            <span className="friends-who"><b>{f.name}</b><small>{f.place ? PLACE[f.place] ?? 'Çevrimiçi' : 'Çevrimdışı'}</small></span>
            <button className="pcard-btn" onClick={() => { if (confirm(`${f.name} arkadaş listenden çıkarılsın mı?`)) act(() => removeFriend(f.id), `${f.name} listeden çıkarıldı.`) }} aria-label={`${f.name} arkadaşlıktan çıkar`}>Çıkar</button>
          </li>
        ))}
      </ul>

      {outgoing.length > 0 && <p className="muted small">Yanıt bekleyen isteklerin: {outgoing.map((f) => f.name).join(', ')}</p>}
      {data.blocked.length > 0 && <details className="friends-blocked">
        <summary>Engellediklerin ({data.blocked.length})</summary>
        <ul className="friends-list">
          {data.blocked.map((b) => <li key={b.id}><b>{b.name}</b><button className="pcard-btn" onClick={() => act(() => unblockPlayer(b.id), `${b.name} için engel kaldırıldı.`)}>Engeli kaldır</button></li>)}
        </ul>
      </details>}
    </div>
  )
}
