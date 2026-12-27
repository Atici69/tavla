import { useCallback, useEffect, useState } from 'react'
import SiteBar from '../site/SiteBar'
import RewardsPanel from '../site/RewardsPanel'
import WeeklyBoard from '../site/WeeklyBoard'
import Snow from '../site/Snow'
import { useProfile } from '../site/profile'
import AdSlot from './AdSlot'
import Learn from './Learn'
import Online from './Online'
import Quick from './Quick'
import Solo from './Solo'
import SalonBrowser from '../site/SalonBrowser'
import AccountButton from '../site/AccountButton'
import { load, playerToken, roomCode, save } from './storage'

const codeFromUrl = () => new URLSearchParams(location.search).get('oda')?.toUpperCase().match(/^[A-Z2-9]{6}$/)?.[0] ?? ''

type Screen = { kind: 'home' } | { kind: 'salons' } | { kind: 'solo' } | { kind: 'learn' } | { kind: 'quick' } | { kind: 'online'; code: string; create: boolean }

interface Row { name: string; wins: number; losses: number; points: number; rating: number }

export default function App() {
  const api = useProfile()
  const [name, setName] = useState(() => load('tavla-name'))
  const [invite, setInvite] = useState(codeFromUrl)
  const [profile, setProfile] = useState<Row | null>(null)
  const [top, setTop] = useState<Row[]>([])
  const [notify, setNotify] = useState<NotificationPermission | 'yok'>(() =>
    typeof Notification === 'undefined' ? 'yok' : Notification.permission)
  const [screen, setScreen] = useState<Screen>(() => {
    // A refresh (or the phone reloading the tab) goes straight back to the seat.
    const code = codeFromUrl()
    return code && load('tavla-room') === code ? { kind: 'online', code, create: false } : { kind: 'home' }
  })

  const home = () => { save('tavla-room', ''); history.replaceState(null, '', location.pathname); setInvite(''); setScreen({ kind: 'home' }) }
  const play = (code: string, create: boolean) => { save('tavla-name', name); setScreen({ kind: 'online', code, create }) }
  const paired = useCallback((code: string) => play(code, false), [name])

  useEffect(() => {
    if (screen.kind !== 'home') return
    let alive = true
    fetch(`/api/profile?token=${playerToken()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((row) => { if (alive) setProfile(row as Row | null) })
      .catch(() => { /* çevrimdışı */ })
    fetch('/api/leaderboard')
      .then((r) => (r.ok ? r.json() : []))
      .then((rows) => { if (alive) setTop(rows as Row[]) })
      .catch(() => { /* çevrimdışı */ })
    return () => { alive = false }
  }, [screen.kind])

  const askNotify = () => {
    if (typeof Notification === 'undefined') return
    Notification.requestPermission().then(setNotify).catch(() => { /* izin verilmedi */ })
  }

  return (
    <div className="app">
      <Snow />
      <SiteBar page="tavla" chips={api.profile?.chips} />
      {screen.kind === 'solo' && <Solo onExit={home} />}
      {screen.kind === 'salons' && (
        <main className="stack-page">
          <section className="panel">
            <h2 className="center-text">Salonlar</h2>
            <SalonBrowser game="tavla" onSit={(code) => play(code, true)} />
          </section>
          <button className="ghost" onClick={home}>← Ana ekran</button>
        </main>
      )}
      {screen.kind === 'learn' && <Learn onExit={home} />}
      {screen.kind === 'quick' && <Quick name={name || 'Oyuncu'} onPaired={paired} onExit={home} />}
      {screen.kind === 'online' && <Online code={screen.code} create={screen.create} name={name || 'Oyuncu'} onExit={home} />}
      {screen.kind === 'home' && (
        <main className="stack-page">
          <section className="panel center hero">
            <h1>{invite ? 'Arkadaşın seni masaya çağırdı' : <>Linki gönder,<br /><em>tavlayı aç.</em></>}</h1>
            <p>Üyelik yok, indirme yok.</p>
            <div className="ad-satiri"><input value={name} onChange={(e) => setName(e.target.value)} maxLength={20} placeholder="Adın" aria-label="Adın" /><AccountButton compact /></div>
            {invite
              ? <button className="gold big" onClick={() => play(invite, false)}>Masaya otur</button>
              : <>
                  <button className="gold big" onClick={() => { save('tavla-name', name); setScreen({ kind: 'salons' }) }}>🏛️ Salonlara gir</button>
                  <button className="ghost" onClick={() => play(roomCode(), true)}>Arkadaşınla oyna</button>
                  <button className="ghost" onClick={() => { save('tavla-name', name); setScreen({ kind: 'quick' }) }}>⚡ Rastgele rakip bul</button>
                  <button className="ghost" onClick={() => setScreen({ kind: 'solo' })}>Bilgisayara karşı oyna</button>
                </>}
          </section>
          <button className="ghost" onClick={() => setScreen({ kind: 'learn' })}>🎬 Tavla bilmiyorum, öğret</button>
          {profile && profile.wins + profile.losses > 0 && (
            <section className="panel center me">
              <h3>Karnen</h3>
              <p><b>{profile.rating}</b> puan · {profile.wins} galibiyet · {profile.losses} mağlubiyet · {profile.points} el puanı</p>
            </section>
          )}
          {top.length > 0 && (
            <section className="panel">
              <h3 className="center-text">🏆 Liderlik tablosu</h3>
              <div className="table-panel">
                <table className="lb">
                  <thead><tr><th>#</th><th>Oyuncu</th><th>Puan</th><th>G</th><th>M</th></tr></thead>
                  <tbody>
                    {top.slice(0, 10).map((row, index) => (
                      <tr key={`${row.name}-${index}`}>
                        <td>{index + 1}</td><td>{row.name}</td><td>{row.rating}</td><td>{row.wins}</td><td>{row.losses}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
          <section className="panel"><h3 className="center-text">Ödüllerin</h3><RewardsPanel api={api} /></section>
          <WeeklyBoard />
          {notify === 'default' && (
            <button className="ghost" onClick={askNotify}>🔔 Sıra sende bildirimini aç</button>
          )}
          <AdSlot place="lobi" />
          <footer>Gerçek parayla bahis yoktur. · <a href="/gizlilik.html">Gizlilik</a></footer>
        </main>
      )}
    </div>
  )
}
