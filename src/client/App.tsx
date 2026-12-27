import { useCallback, useEffect, useState } from 'react'
import { usePresence } from '../site/FriendsPanel'
import SiteBar from '../site/SiteBar'
import RewardsPanel from '../site/RewardsPanel'
import WeeklyBoard from '../site/WeeklyBoard'
import Snow from '../site/Snow'
import { useProfile } from '../site/profile'
import { loadMe } from '../site/account'
import type { salonView } from '../site/salons'
import AdSlot from './AdSlot'
import Learn from './Learn'
import Online from './Online'
import Profile, { Avatar, type ProfileRow } from './Profile'
import Quick from './Quick'
import SettingsSheet from './Settings'
import Solo from './Solo'
import SalonBrowser from '../site/SalonBrowser'
import { themeClasses, useSettings } from './settings'
import { load, playerToken, roomCode, save } from './storage'

const codeFromUrl = () => new URLSearchParams(location.search).get('oda')?.toUpperCase().match(/^[A-Z2-9]{6}$/)?.[0] ?? ''

type Screen =
  | { kind: 'home' } | { kind: 'salons' } | { kind: 'solo' } | { kind: 'learn' } | { kind: 'quick' } | { kind: 'profile' }
  | { kind: 'online'; code: string; create: boolean }

type Live = { players: number; tables: number; playing: number; waiting: number }
type SalonRow = ReturnType<typeof salonView>

function LiveLine({ live }: { live: Live | null }) {
  if (!live) return <p className="canli"><span><span className="nokta" />Canlı bilgiler yükleniyor…</span></p>
  return (
    <p className="canli" aria-live="polite">
      <span><span className="nokta" /><b>{live.players}</b> oyuncu masada</span>
      <span><b>{live.playing}</b> oyun sürüyor</span>
      <span><b>{live.waiting}</b> kişi rakip arıyor</span>
    </p>
  )
}

export default function App() {
  const api = useProfile()
  usePresence('tavla')
  const settings = useSettings()
  const [name, setName] = useState(() => load('tavla-name'))
  const [invite, setInvite] = useState(codeFromUrl)
  const [profile, setProfile] = useState<ProfileRow | null>(null)
  const [avatar, setAvatar] = useState('')
  const [top, setTop] = useState<ProfileRow[]>([])
  const [live, setLive] = useState<Live | null>(null)
  const [salons, setSalons] = useState<SalonRow[]>([])
  const [board, setBoard] = useState<'haftalik' | 'puan'>('haftalik')
  const [showSettings, setShowSettings] = useState(false)
  const [notify, setNotify] = useState<NotificationPermission | 'yok'>(() =>
    typeof Notification === 'undefined' ? 'yok' : Notification.permission)
  const [screen, setScreen] = useState<Screen>(() => {
    // A refresh (or the phone reloading the tab) goes straight back to the seat.
    const code = codeFromUrl()
    return code && load('tavla-room') === code ? { kind: 'online', code, create: false } : { kind: 'home' }
  })

  const home = () => { save('tavla-room', ''); history.replaceState(null, '', location.pathname); setInvite(''); setScreen({ kind: 'home' }) }
  const keepName = () => save('tavla-name', name)
  const play = (code: string, create: boolean) => { keepName(); setScreen({ kind: 'online', code, create }) }
  const paired = useCallback((code: string) => { save('tavla-name', name); setScreen({ kind: 'online', code, create: false }) }, [name])
  const toSolo = useCallback(() => setScreen({ kind: 'solo' }), [])

  useEffect(() => {
    if (screen.kind !== 'home') return
    let alive = true
    const json = <T,>(url: string, fallback: T) => fetch(url).then((r) => (r.ok ? r.json() as Promise<T> : fallback)).catch(() => fallback)
    void json<ProfileRow | null>(`/api/profile?token=${playerToken()}`, null).then((row) => { if (alive) setProfile(row) })
    void json<ProfileRow[]>('/api/leaderboard', []).then((rows) => { if (alive) setTop(rows) })
    void loadMe().then((me) => { if (alive) setAvatar(me.account?.avatar ?? '') })
    const refresh = () => {
      void json<Live | null>('/api/tavla/canli', null).then((d) => { if (alive && d) setLive(d) })
      void json<SalonRow[]>('/api/salonlar/tavla', []).then((d) => { if (alive && d.length) setSalons(d) })
    }
    refresh()
    const timer = window.setInterval(refresh, 15000)
    return () => { alive = false; clearInterval(timer) }
  }, [screen.kind])

  const askNotify = () => {
    if (typeof Notification === 'undefined') return
    Notification.requestPermission().then(setNotify).catch(() => { /* izin verilmedi */ })
  }

  const games = (profile?.wins ?? 0) + (profile?.losses ?? 0)
  const level = api.profile?.level

  return (
    <div className={`app tavla-app ${themeClasses(settings)}`}>
      <Snow />
      {screen.kind !== 'online' && screen.kind !== 'solo' && <SiteBar page="tavla" chips={api.profile?.chips} />}
      {showSettings && <SettingsSheet onClose={() => setShowSettings(false)} />}
      {screen.kind === 'solo' && <Solo onExit={home} onSettings={() => setShowSettings(true)} />}
      {screen.kind === 'profile' && <Profile name={name} onName={setName} onExit={home} onInvite={(code) => play(code, true)} />}
      {screen.kind === 'salons' && (
        <main className="stack-page">
          <section className="panel">
            <div className="bolum-basligi"><h2>Salonlar</h2><button className="ghost" onClick={home}>← Lobi</button></div>
            <SalonBrowser game="tavla" dark onSit={(code) => play(code, true)} />
          </section>
        </main>
      )}
      {screen.kind === 'learn' && <Learn onExit={home} onPlay={toSolo} />}
      {screen.kind === 'quick' && <Quick name={name || 'Oyuncu'} onPaired={paired} onExit={home} onBot={toSolo} />}
      {screen.kind === 'online' && <Online code={screen.code} create={screen.create} name={name || 'Oyuncu'} onExit={home} onSettings={() => setShowSettings(true)} />}
      {screen.kind === 'home' && (
        <main className="stack-page">
          <h1 style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>Ultra Tavla</h1>
          <section className="panel lobi-ust">
            <Avatar name={name || 'Oyuncu'} src={avatar} />
            {name
              ? <button className="oyuncu-ozet" onClick={() => setScreen({ kind: 'profile' })} aria-label="Profilini aç">
                  <b>{name}</b>
                  <small>{profile ? `${profile.rating} puan · ${profile.wins}G ${profile.losses}M` : 'Yeni oyuncu'}{level ? ` · Seviye ${level}` : ''}</small>
                </button>
              : <form className="ad-girisi" style={{ flex: 1 }} onSubmit={(e) => { e.preventDefault(); keepName() }}>
                  <input value={name} onChange={(e) => setName(e.target.value)} maxLength={20} placeholder="Adını yaz" aria-label="Adın" />
                </form>}
            <button className="ikon-dugme" onClick={() => setShowSettings(true)} aria-label="Ayarlar">⚙</button>
          </section>

          {invite ? (
            <section className="panel hero davet-karti">
              <h2>Arkadaşın seni masaya çağırdı</h2>
              <p>Masa kodu {invite}. Otur, oyun hemen başlasın.</p>
              <button className="gold hemen-oyna" onClick={() => play(invite, false)}>Masaya otur</button>
              <button className="ghost" onClick={home}>Davet olmadan devam et</button>
            </section>
          ) : (
            <section className="panel hero">
              <button className="gold hemen-oyna" onClick={() => { keepName(); setScreen({ kind: 'quick' }) }}>
                🎲 Hemen oyna<small>Rastgele bir rakiple masaya otur</small>
              </button>
              <div className="secenekler">
                <button className="secenek" onClick={() => play(roomCode(), true)}><span aria-hidden>🤝</span>Arkadaşınla<small>Link gönder</small></button>
                <button className="secenek" onClick={toSolo}><span aria-hidden>🤖</span>Bilgisayara karşı<small>3 zorluk</small></button>
                <button className="secenek" onClick={() => { keepName(); setScreen({ kind: 'salons' }) }}><span aria-hidden>🏛️</span>Salonlar<small>Masa seç</small></button>
              </div>
              <LiveLine live={live} />
            </section>
          )}

          {salons.length > 0 && (
            <section className="panel">
              <div className="bolum-basligi"><h3>Açık salonlar</h3><button className="ghost" onClick={() => setScreen({ kind: 'salons' })}>Tümü</button></div>
              <div className="salon-ozet">
                {salons.map((s) => {
                  const waiting = s.tables.find((t) => t.players.length === 1)
                  return (
                    <div key={s.salon.id} className="salon-satir">
                      <div><b>{s.salon.name}</b><small>{s.salon.note} · {s.players ? `${s.players} oyuncu` : 'masalar boş'}{waiting ? ' · rakip bekleyen masa var' : ''}</small></div>
                      <button className="ghost" onClick={() => play((waiting ?? s.tables.find((t) => t.players.length === 0) ?? s.tables[0]).code, true)}>{waiting ? 'Rakip ol' : 'Masa aç'}</button>
                    </div>
                  )
                })}
              </div>
            </section>
          )}

          <section className="panel">
            <div className="bolum-basligi"><h3>Günlük görevler ve ödüller</h3></div>
            <RewardsPanel api={api} />
          </section>

          <section className="panel">
            <div className="sekmeler" role="tablist" aria-label="Sıralama">
              <button role="tab" aria-selected={board === 'haftalik'} onClick={() => setBoard('haftalik')}>Haftalık</button>
              <button role="tab" aria-selected={board === 'puan'} onClick={() => setBoard('puan')}>Tavla puanı</button>
            </div>
            {board === 'haftalik' ? <WeeklyBoard /> : top.length === 0 ? <p className="bos-durum">Henüz puanlı oyuncu yok. İlk online eli kazanan listeye girer.</p> : (
              <div className="table-panel">
                <table className="lb">
                  <thead><tr><th>#</th><th>Oyuncu</th><th>Puan</th><th>G</th><th>M</th></tr></thead>
                  <tbody>
                    {top.slice(0, 10).map((row, index) => (
                      <tr key={`${row.name}-${index}`}><td>{index + 1}</td><td>{row.name}</td><td>{row.rating}</td><td>{row.wins}</td><td>{row.losses}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <div className="kucuk-linkler">
            <button className="ghost" onClick={() => setScreen({ kind: 'learn' })}>🎓 Tavla öğren</button>
            {name && <button className="ghost" onClick={() => setScreen({ kind: 'profile' })}>👤 Profilim{games ? ` (${games} oyun)` : ''}</button>}
            {notify === 'default' && <button className="ghost" onClick={askNotify}>🔔 Sıra sende bildirimi</button>}
          </div>
          <AdSlot place="lobi" />
          <footer>Gerçek parayla bahis yoktur. Çipler yalnızca oyun içindir. · <a href="/gizlilik.html">Gizlilik</a></footer>
        </main>
      )}
    </div>
  )
}
