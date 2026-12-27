import { useEffect, useState } from 'react'
import { badgesOf, favouriteMode, MODE_LABEL, type MatchRecord, type PlayerProfile } from '../shared/profile'
import { loadMe } from '../site/account'
import { readFriends, readSolo, removeFriend, type Friend } from './social'
import { joinPlatform } from '../site/platform'
import { playerToken, roomCode, save } from './storage'

export type ProfileRow = Omit<PlayerProfile, 'token'>

const KIND: Record<MatchRecord['kind'], string> = { single: 'Tek oyun', gammon: 'Mars', backgammon: 'Katmerli mars', resign: 'Pes', drop: 'Katlama reddi' }
const when = (at: number) => new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(at)

export function Avatar({ name, src, size = '' }: { name: string; src?: string; size?: '' | 'buyuk' | 'kucuk' }) {
  return <span className={`avatar ${size}`} aria-hidden>{src ? <img src={src} alt="" referrerPolicy="no-referrer" /> : (name.trim()[0] ?? '?').toLocaleUpperCase('tr-TR')}</span>
}

/** Arkadaşın güncel puanı herkese açık kimlikle sorulur; anahtarı paylaşılmaz. */
function FriendRow({ friend, onRemove, onInvite }: { friend: Friend; onRemove: () => void; onInvite: () => void }) {
  const [info, setInfo] = useState<{ rating: number; wins: number; losses: number; name: string } | null>(null)
  useEffect(() => {
    let alive = true
    fetch(`/api/tavla/oyuncu?id=${friend.id}`).then((r) => (r.ok ? r.json() : null)).then((d) => { if (alive) setInfo(d as typeof info) }).catch(() => { /* çevrimdışı */ })
    return () => { alive = false }
  }, [friend.id])
  return (
    <li>
      <Avatar name={info?.name ?? friend.name} size="kucuk" />
      <div><b>{info?.name ?? friend.name}</b><small>{info ? `${info.rating} puan · ${info.wins}G ${info.losses}M` : 'Puan bilgisi yok'}</small></div>
      <button className="ghost chip" onClick={onInvite}>Davet et</button>
      <ShareToAccount id={friend.id} />
      <button className="ikon-dugme" style={{ width: 36, height: 36, fontSize: 14 }} onClick={onRemove} aria-label={`${friend.name} arkadaş listesinden çıkar`}>✕</button>
    </li>
  )
}

/** Tarayıcıdaki arkadaşı ortak hesaba ekler: diğer oyunlarda da arkadaş görünür, bildirim gider. */
function ShareToAccount({ id }: { id: string }) {
  const [state, setState] = useState<'' | 'bekliyor' | 'tamam' | string>('')
  const add = async () => {
    setState('bekliyor')
    try {
      await joinPlatform()
      const r = await fetch('/api/platform/arkadaslar/tavla', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) })
      const data = await r.json().catch(() => ({})) as { error?: string }
      setState(r.ok ? 'tamam' : data.error ?? 'Eklenemedi')
    } catch { setState('Bağlantı sorunu') }
  }
  if (state === 'tamam') return <small className="muted">İstek gitti</small>
  if (state && state !== 'bekliyor') return <small className="muted" title={state}>⚠️</small>
  return <button className="ghost chip" disabled={state === 'bekliyor'} onClick={() => void add()} title="Bütün oyunlarda arkadaş olun">Hesaba ekle</button>
}

interface Props {
  name: string
  onName: (name: string) => void
  onExit: () => void
  onInvite: (code: string) => void
}

export default function Profile({ name, onName, onExit, onInvite }: Props) {
  const [row, setRow] = useState<ProfileRow | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [avatar, setAvatar] = useState('')
  const [friends, setFriends] = useState(readFriends)
  const [draft, setDraft] = useState(name)
  const solo = readSolo()

  useEffect(() => {
    let alive = true
    fetch(`/api/profile?token=${playerToken()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (alive) { setRow(d as ProfileRow | null); setLoaded(true) } })
      .catch(() => { if (alive) setLoaded(true) })
    void loadMe().then((me) => { if (alive && me.account?.avatar) setAvatar(me.account.avatar) })
    return () => { alive = false }
  }, [])

  const wins = row?.wins ?? 0
  const losses = row?.losses ?? 0
  const games = wins + losses
  const badges = badgesOf({ wins, losses, rating: row?.rating ?? 1000, ...row }, { beatHardBot: solo.hard.wins > 0 })
  const fav = favouriteMode(row?.modes)
  const soloGames = solo.easy.wins + solo.easy.losses + solo.medium.wins + solo.medium.losses + solo.hard.wins + solo.hard.losses

  const saveName = () => { const clean = draft.trim().slice(0, 20); if (clean) { save('tavla-name', clean); onName(clean) } }
  const invite = () => onInvite(roomCode())

  return (
    <main className="stack-page">
      <section className="panel">
        <div className="profil-bas">
          <Avatar name={name || 'Oyuncu'} src={avatar} size="buyuk" />
          <div>
            <h2>{name || 'Oyuncu'}</h2>
            <span className="kimlik">{row?.id ? `Oyuncu kimliği: ${row.id}` : 'İlk online elden sonra kimliğin oluşur'}</span>
            <form className="ad-girisi" onSubmit={(e) => { e.preventDefault(); saveName() }}>
              <input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={20} aria-label="Oyuncu adı" placeholder="Adın" />
              <button className="ghost chip" disabled={!draft.trim() || draft.trim() === name}>Kaydet</button>
            </form>
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="bolum-basligi"><h3>Online istatistikler</h3>{row && <span className="muted">{row.rating} puan</span>}</div>
        {!loaded ? <p className="bos-durum">Yükleniyor…</p> : (
          <>
            <div className="istatistik">
              <div><b>{wins}</b><small>Galibiyet</small></div>
              <div><b>{losses}</b><small>Mağlubiyet</small></div>
              <div><b>{games ? `%${Math.round((wins / games) * 100)}` : '–'}</b><small>Galibiyet oranı</small></div>
              <div><b>{games}</b><small>Toplam oyun</small></div>
            </div>
            <p className="muted" style={{ marginTop: 10 }}>
              En çok oynanan: <b>{fav ? MODE_LABEL[fav] : 'henüz yok'}</b>
              {row?.bestStreak ? <> · En uzun seri: <b>{row.bestStreak}</b></> : null}
              {row?.gammons ? <> · Mars: <b>{row.gammons}</b></> : null}
            </p>
            {!games && <p className="bos-durum">Online bir el oynayınca istatistiklerin burada görünür.</p>}
          </>
        )}
      </section>

      <section className="panel">
        <div className="bolum-basligi"><h3>Bilgisayara karşı</h3></div>
        {soloGames === 0 ? <p className="bos-durum">Henüz bilgisayarla oynamadın.</p> : (
          <div className="istatistik" style={{ gridTemplateColumns: 'repeat(3,1fr)' }}>
            <div><b>{solo.easy.wins}-{solo.easy.losses}</b><small>Kolay</small></div>
            <div><b>{solo.medium.wins}-{solo.medium.losses}</b><small>Orta</small></div>
            <div><b>{solo.hard.wins}-{solo.hard.losses}</b><small>Zor</small></div>
          </div>
        )}
      </section>

      <section className="panel">
        <div className="bolum-basligi"><h3>Başarı rozetleri</h3><span className="muted">{badges.filter((b) => b.earned).length}/{badges.length}</span></div>
        <div className="rozetler">
          {badges.map((b) => (
            <div key={b.id} className={`rozet${b.earned ? ' kazanildi' : ''}`} aria-label={`${b.title}: ${b.detail}${b.earned ? ', kazanıldı' : ', henüz kazanılmadı'}`}>
              <span aria-hidden>{b.icon}</span><b>{b.title}</b><small>{b.detail}</small>
            </div>
          ))}
        </div>
      </section>

      <section className="panel">
        <div className="bolum-basligi"><h3>Son maçlar</h3></div>
        {row?.recent?.length ? (
          <ul className="mac-listesi">
            {row.recent.map((m, i) => (
              <li key={`${m.at}-${i}`} className={m.won ? 'kazandi' : ''}>
                <div><b>{m.won ? 'Kazandın' : 'Kaybettin'} · {m.opponent}</b><small>{KIND[m.kind]} · {MODE_LABEL[m.mode]} · {when(m.at)}</small></div>
                {m.won && <b>+{m.points}</b>}
              </li>
            ))}
          </ul>
        ) : <p className="bos-durum">Maç geçmişin bu sürümden sonra oynadığın online ellerle dolacak.</p>}
      </section>

      <section className="panel">
        <div className="bolum-basligi"><h3>Arkadaşlar</h3><button className="ghost" onClick={invite}>+ Masa aç, davet et</button></div>
        {friends.length ? (
          <ul className="arkadas-listesi">
            {friends.map((f) => <FriendRow key={f.id} friend={f} onInvite={invite} onRemove={() => setFriends(removeFriend(f.id))} />)}
          </ul>
        ) : <p className="bos-durum">Bir maçtan sonra rakibini "Arkadaş ekle" ile listene ekleyebilirsin. Liste bu cihazda saklanır.</p>}
      </section>

      <button className="ghost" onClick={onExit}>← Lobiye dön</button>
    </main>
  )
}
