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
  { key: 'okey', name: 'oyun.okey', line: 'hm.okeyAlt', link: '/okey/?oyun=okey', badge: 'hm.enSevilen', tiles: [['7', 'r'], ['8', 'r'], ['9', 'r']] },
  { key: '101', name: 'oyun.101', line: 'ok.101Alt', link: '/okey/?oyun=101', badge: 'hm.strateji', tiles: [['10', 'b'], ['10', 'k'], ['10', 'y']] },
  { key: 'tavla', name: 'oyun.tavla', line: 'hm.tavlaAlt', link: '/tavla/', badge: 'hm.klasik', tiles: [] },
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
            <span className="live-dot">{t('hm.canli')}</span>
            <h1>{banner.title}</h1>
            <p>{banner.text}</p>
            {banner.link && <a className="cta" href={banner.link}>{banner.button || t('ui.hemenOyna')} <b>›</b></a>}
          </div>
        </article>
      ))}
      <button className="arrow left" aria-label={t('hm.onceki')} onClick={() => go(-1)}>‹</button>
      <button className="arrow right" aria-label={t('hm.sonraki')} onClick={() => go(1)}>›</button>
      <div className="dots">{banners.map((_, i) => <button key={i} className={i === index ? 'on' : ''} aria-label={t('hm.slayt', { n: i + 1 })} onClick={() => setIndex(i)} />)}</div>
    </section>
  )
}

function Ticker({ lines }: { lines: string[] }) {
  if (!lines.length) return null
  const row = [...lines, ...lines]
  return <div className="ticker" aria-label={t('hm.duyurular')}><div className="ticker-row">{row.map((line, i) => <span key={i}>✦ {line}</span>)}</div></div>
}

/** İlk üç oyunun altında, aynı büyük kartlarla kayan şerit: Okey sitesindeki diğer bütün oyunlar. */
const MORE = [
  { key: 'domino', emoji: '🁫', badge: 'hm.tur.masa', link: '/oyunlar/?oyun=domino', color: '#ff7a00' },
  { key: 'kizma', emoji: '🎲', badge: 'hm.tur.masa', link: '/oyunlar/?oyun=kizma', color: '#e53935' },
  { key: 'emlak', emoji: '🏘️', badge: 'hm.tur.masa', link: '/oyunlar/?oyun=emlak', color: '#2e9d4f' },
  { key: 'satranc', emoji: '♞', badge: 'hm.tur.strateji', link: '/oyunlar/?oyun=satranc', color: '#5c4bdb' },
  { key: 'dama', emoji: '⛀', badge: 'hm.tur.strateji', link: '/oyunlar/?oyun=dama', color: '#b5651d' },
  { key: 'dorttas', emoji: '🔴', badge: 'hm.tur.strateji', link: '/oyunlar/?oyun=dorttas', color: '#1e88e5' },
  { key: 'reversi', emoji: '⚫', badge: 'hm.tur.strateji', link: '/oyunlar/?oyun=reversi', color: '#00897b' },
  { key: 'sudoku', emoji: '🔢', badge: 'hm.tur.bulmaca', link: '/oyunlar/?bulmaca=sudoku', color: '#d81b60' },
  { key: 'kelime', emoji: '🔤', badge: 'hm.tur.bulmaca', link: '/oyunlar/?bulmaca=kelime', color: '#8e24aa' },
] as const

export function MoreGames() {
  const track = useRef<HTMLDivElement>(null)
  const [paused, setPaused] = useState(false)
  const step = (dir: number) => {
    const el = track.current
    const card = el?.querySelector<HTMLElement>('.game')
    if (!el || !card) return
    const width = card.offsetWidth + 16
    const rtl = getComputedStyle(el).direction === 'rtl'
    const end = Math.abs(el.scrollLeft) + el.clientWidth >= el.scrollWidth - 4
    if (dir > 0 && end) el.scrollTo({ left: 0, behavior: 'smooth' })
    else el.scrollBy({ left: dir * width * (rtl ? -1 : 1), behavior: 'smooth' })
  }
  useEffect(() => {
    if (paused || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const timer = window.setInterval(() => step(1), 3000)
    return () => window.clearInterval(timer)
  }, [paused])
  return (
    <div className="more-wrap" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onTouchStart={() => setPaused(true)}>
      <button className="track-arrow left" aria-label={t('hm.onceki')} onClick={() => step(-1)}>‹</button>
      <div className="game-track" ref={track} role="list" aria-label={t('hm.digerOyunlar')}>
        {MORE.map((game) => (
          <a key={game.key} role="listitem" className={`game g-${game.key}`} href={game.link} style={{ ['--c' as string]: game.color }}>
            <span className="badge">{t(game.badge)}</span>
            <div className="art"><span className="emoji-art" aria-hidden>{game.emoji}</span></div>
            <h3>{t(`oyun.${game.key}`)}</h3>
            <p>{t(`satir.${game.key}`)}</p>
            <span className="play">{t('hm.hemenOk')}</span>
          </a>
        ))}
      </div>
      <button className="track-arrow right" aria-label={t('hm.sonraki')} onClick={() => step(1)}>›</button>
    </div>
  )
}

function Games() {
  return (
    <section className="games" id="oyunlar">
      <h2 className="title"><span>{t('hm.oyununuSec')}</span></h2>
      <div className="game-grid">
        {GAMES.map((game) => (
          <a key={game.key} className={`game g-${game.key}`} href={game.link}>
            <span className="badge">{t(game.badge)}</span>
            <div className="art">
              {game.key === 'tavla'
                ? <div className="dice"><i>⚄</i><i>⚂</i></div>
                : <div className="tiles">{game.tiles.map(([n, c], i) => <b key={i} className={`t-${c}`}>{n}</b>)}</div>}
            </div>
            <h3>{t(game.name)}</h3>
            <p>{t(game.line)}</p>
            <span className="play">{t('hm.hemenOk')}</span>
          </a>
        ))}
      </div>
      <MoreGames />
      <a className="more-games" href="/oyunlar/">{t('hm.tumOyunlar')}</a>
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
      <h2 className="title"><span>{t('hm.kareler')}</span></h2>
      <div className="shot-track" ref={track}>
        {shots.map((shot, i) => (
          <figure key={i} className="shot"><Picture src={shot.image} alt={shot.caption || t('hm.goruntu')} /><figcaption>{shot.caption}</figcaption></figure>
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
          : <button className="yt" onClick={() => setOpen(true)} aria-label={t('hm.videoOynat', { title: video.title })}>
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
      <h2 className="title"><span>{t('hm.videolar')}</span></h2>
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
    return giris === 'hata' ? t('hm.girisHata') : giris === 'kapali' ? t('hm.girisKapali') : ''
  })

  const api = useProfile()
  usePresence('merkez')

  return (
    <div className="home">
      <div className="orbs" aria-hidden="true"><i /><i /><i /><i /></div>
      <Snow />
      <SiteBar page="home" chips={api.profile?.chips} />
      <Ticker lines={newYearState(Date.now()).theme ? [t('hm.yilbasi'), ...content.ticker] : content.ticker} />
      {notice && <div className="notice" role="status">{notice}<button onClick={() => { setNotice(''); history.replaceState(null, '', '/') }}>✕</button></div>}
      <main>
        <a className="hemen" href="/okey/?oyun=okey&hemen=1"><b>{t('ob.hemen')}</b><small>{t('hm.hemenAlt')}</small></a>
        <Hero content={content} />
        <section className="blok" id="profil">
          <h2>{t('profil.baslik')}</h2>
          <PlayerCard />
        </section>
        <section className="blok" id="arkadaslar">
          <h2>{t('ui.arkadaslarim')}</h2>
          <FriendsPanel />
        </section>
        <section className="blok">
          <h2>{t('ui.odullerin')}</h2>
          <RewardsPanel api={api} />
        </section>
        <Games />
        <section className="blok"><WeeklyBoard /></section>
        <Shots content={content} />
        <Videos content={content} />
        <AdSlot place="lobi" />
        <section className="why">
          <div><b>⚡</b><h3>{t('hm.f1')}</h3><p>{t('hm.f1t')}</p></div>
          <div><b>👥</b><h3>{t('hm.f2')}</h3><p>{t('hm.f2t')}</p></div>
          <div><b>🤖</b><h3>{t('hm.f3')}</h3><p>{t('hm.f3t')}</p></div>
          <div><b>🛡️</b><h3>{t('hm.f4')}</h3><p>{t('hm.f4t')}</p></div>
        </section>
      </main>
      <NotesBell />
      <footer className="foot">{t('ui.altBilgi')} · <a href="/gizlilik.html">{t('ui.gizlilik')}</a></footer>
    </div>
  )
}
