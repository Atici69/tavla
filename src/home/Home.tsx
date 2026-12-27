import { useEffect, useRef, useState } from 'react'
import AdSlot from '../client/AdSlot'
import SiteBar from '../site/SiteBar'
import RewardsPanel from '../site/RewardsPanel'
import WeeklyBoard from '../site/WeeklyBoard'
import Snow from '../site/Snow'
import PlayerCard from '../site/PlayerCard'
import FriendsPanel, { NotesBell, usePresence } from '../site/FriendsPanel'
import { t } from '../i18n'
import { useProfile } from '../site/profile'
import { newYearState } from '../site/rewards'
import { DEFAULT_CONTENT, youtubeId, type SiteContent, type Video } from '../site/content'

const GAMES = [
  { key: 'okey', name: 'Klasik Okey', line: 'Taşlarını diz, okeyi yakala.', link: '/okey/?oyun=okey', badge: 'En sevilen', tiles: [['7', 'r'], ['8', 'r'], ['9', 'r']] },
  { key: '101', name: '101 Okey', line: '101 ile aç, perlerini işle.', link: '/okey/?oyun=101', badge: 'Strateji', tiles: [['10', 'b'], ['10', 'k'], ['10', 'y']] },
  { key: 'tavla', name: 'Tavla', line: 'Zarı at, pulları topla, mars et.', link: '/tavla/', badge: 'Klasik', tiles: [] },
] as const

/** Görsel yüklenemezse (henüz eklenmemişse) yerine ışıklı bir zemin gösterilir. */
function Picture({ src, alt, className, eager }: { src: string; alt: string; className?: string; eager?: boolean }) {
  const [broken, setBroken] = useState(!src)
  useEffect(() => setBroken(!src), [src])
  return broken
    ? <div className={`pic-fallback ${className ?? ''}`} role="img" aria-label={alt}><span>{alt}</span></div>
    : <img className={className} src={src} alt={alt} loading={eager ? 'eager' : 'lazy'} onError={() => setBroken(true)} />
}

function Hero({ content }: { content: SiteContent }) {
  const banners = content.banners.length ? content.banners : DEFAULT_CONTENT.banners
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  useEffect(() => {
    if (paused) return
    const timer = window.setInterval(() => setIndex((i) => (i + 1) % banners.length), 5500)
    return () => window.clearInterval(timer)
  }, [banners.length, paused])
  const go = (step: number) => setIndex((i) => (i + step + banners.length) % banners.length)

  return (
    <section className="hero" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} aria-roledescription="slayt gösterisi">
      {banners.map((banner, i) => (
        <article key={i} className={`slide ${i === index ? 'on' : ''}`} aria-hidden={i !== index}>
          <Picture className="slide-img" src={banner.image} alt={banner.title} eager />
          <div className="slide-shade" />
          <div className="slide-copy">
            <span className="live-dot">CANLI MASALAR</span>
            <h1>{banner.title}</h1>
            <p>{banner.text}</p>
            {banner.link && <a className="cta" href={banner.link}>{banner.button || 'Hemen oyna'} <b>›</b></a>}
          </div>
        </article>
      ))}
      <button className="arrow left" aria-label="Önceki" onClick={() => go(-1)}>‹</button>
      <button className="arrow right" aria-label="Sonraki" onClick={() => go(1)}>›</button>
      <div className="dots">{banners.map((_, i) => <button key={i} className={i === index ? 'on' : ''} aria-label={`${i + 1}. slayt`} onClick={() => setIndex(i)} />)}</div>
    </section>
  )
}

function Ticker({ lines }: { lines: string[] }) {
  if (!lines.length) return null
  const row = [...lines, ...lines]
  return <div className="ticker" aria-label="Duyurular"><div className="ticker-row">{row.map((line, i) => <span key={i}>✦ {line}</span>)}</div></div>
}

function Games() {
  return (
    <section className="games" id="oyunlar">
      <h2 className="title"><span>Oyununu seç</span></h2>
      <div className="game-grid">
        {GAMES.map((game) => (
          <a key={game.key} className={`game g-${game.key}`} href={game.link}>
            <span className="badge">{game.badge}</span>
            <div className="art">
              {game.key === 'tavla'
                ? <div className="dice"><i>⚄</i><i>⚂</i></div>
                : <div className="tiles">{game.tiles.map(([n, c], i) => <b key={i} className={`t-${c}`}>{n}</b>)}</div>}
            </div>
            <h3>{game.name}</h3>
            <p>{game.line}</p>
            <span className="play">Hemen oyna ›</span>
          </a>
        ))}
      </div>
      <a className="more-games" href="/oyunlar/">🎲 Domino, Kızma Birader, Emlak Ustası ve diğer oyunlar ›</a>
    </section>
  )
}

function Shots({ content }: { content: SiteContent }) {
  const shots = content.shots
  const track = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = track.current
    if (!el || shots.length < 2) return
    const timer = window.setInterval(() => {
      const card = el.querySelector<HTMLElement>('.shot')
      if (!card) return
      const end = el.scrollLeft + el.clientWidth >= el.scrollWidth - 4
      el.scrollTo({ left: end ? 0 : el.scrollLeft + card.offsetWidth + 14, behavior: 'smooth' })
    }, 3500)
    return () => window.clearInterval(timer)
  }, [shots.length])
  if (!shots.length) return null
  return (
    <section className="shots">
      <h2 className="title"><span>Oyundan kareler</span></h2>
      <div className="shot-track" ref={track}>
        {shots.map((shot, i) => (
          <figure key={i} className="shot"><Picture src={shot.image} alt={shot.caption || 'Oyun görüntüsü'} /><figcaption>{shot.caption}</figcaption></figure>
        ))}
      </div>
    </section>
  )
}

function VideoCard({ video }: { video: Video }) {
  const [open, setOpen] = useState(false)
  const id = youtubeId(video.url)
  return (
    <figure className="video">
      {id
        ? open
          ? <iframe src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`} title={video.title} allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen />
          : <button className="yt" onClick={() => setOpen(true)} aria-label={`${video.title} videosunu oynat`}>
              <img src={video.poster || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`} alt="" loading="lazy" /><span className="playbtn">▶</span>
            </button>
        : <video src={video.url} poster={video.poster || undefined} muted autoPlay loop playsInline controls preload="metadata" />}
      <figcaption>{video.title}</figcaption>
    </figure>
  )
}

function Videos({ content }: { content: SiteContent }) {
  if (!content.videos.length) return null
  return (
    <section className="videos">
      <h2 className="title"><span>Oyun videoları</span></h2>
      <div className="video-grid">{content.videos.map((video, i) => <VideoCard key={i} video={video} />)}</div>
    </section>
  )
}

export default function Home() {
  const [content, setContent] = useState<SiteContent>(DEFAULT_CONTENT)
  useEffect(() => {
    fetch('/api/site').then((r) => (r.ok ? r.json() : null)).then((data) => { if (data) setContent(data as SiteContent) }).catch(() => { /* varsayılan içerik kalır */ })
  }, [])
  useEffect(() => { document.title = `${content.brand} · Okey, 101 ve Tavla` }, [content.brand])
  const [notice, setNotice] = useState(() => {
    const giris = new URLSearchParams(location.search).get('giris')
    return giris === 'hata' ? 'Giriş tamamlanamadı, tekrar dener misin?' : giris === 'kapali' ? 'Bu giriş yolu henüz açılmadı.' : ''
  })

  const api = useProfile()
  usePresence('merkez')

  return (
    <div className="home">
      <div className="orbs" aria-hidden="true"><i /><i /><i /><i /></div>
      <Snow />
      <SiteBar page="home" chips={api.profile?.chips} />
      <Ticker lines={newYearState(Date.now()).theme ? ['🎄 Yılbaşı hediyesi: 31 Aralık ve 1 Ocak’ta giren herkese +2027 çip', ...content.ticker] : content.ticker} />
      {notice && <div className="notice" role="status">{notice}<button onClick={() => { setNotice(''); history.replaceState(null, '', '/') }}>✕</button></div>}
      <main>
        <a className="hemen" href="/okey/?oyun=okey&hemen=1"><b>▶ Hemen oyna</b><small>Seni uygun bir okey masasına oturtalım</small></a>
        <Hero content={content} />
        <section className="blok" id="profil">
          <h2>{t('profil.baslik')}</h2>
          <PlayerCard />
        </section>
        <section className="blok" id="arkadaslar">
          <h2>Arkadaşlarım</h2>
          <FriendsPanel />
        </section>
        <section className="blok">
          <h2>Ödüllerin</h2>
          <RewardsPanel api={api} />
        </section>
        <Games />
        <section className="blok"><WeeklyBoard /></section>
        <Shots content={content} />
        <Videos content={content} />
        <AdSlot place="lobi" />
        <section className="why">
          <div><b>⚡</b><h3>Hemen başla</h3><p>Üyelik yok, indirme yok. Adını yaz, masaya otur.</p></div>
          <div><b>👥</b><h3>Arkadaşınla oyna</h3><p>Davet linkini WhatsApp’tan gönder, aynı masada buluşun.</p></div>
          <div><b>🤖</b><h3>Bilgisayara karşı</h3><p>Rakip yoksa botlara karşı çalış, elini geliştir.</p></div>
          <div><b>🛡️</b><h3>Adil oyun</h3><p>Taşlar ve zar sunucuda dağıtılır, hamleler sunucuda doğrulanır.</p></div>
        </section>
      </main>
      <NotesBell />
      <footer className="foot">Gerçek parayla bahis yoktur; çipler oyun içidir. · <a href="/gizlilik.html">Gizlilik</a></footer>
    </div>
  )
}
