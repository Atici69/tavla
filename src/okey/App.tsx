import { useState } from 'react'
import Table from './table/Table'
import Lobby from './table/Lobby'
import type { Online } from './table/useTable'
import {
  ArrowRight, Bell, ChevronDown, CircleHelp, Crown, Gamepad2, Gem,
  Gift, History, Home, Menu, MessageCircle, Search, ShieldCheck,
  Sparkles, Star, Trophy, Users, X
} from 'lucide-react'

type GameKey = 'okey' | '101'

const games: { key: GameKey; name: string; subtitle: string; tag: string; icon: string }[] = [
  { key: 'okey', name: 'Klasik Okey', subtitle: 'Taşlarını diz, doğru anı yakala.', tag: 'En sevilen', icon: '◈' },
  { key: '101', name: '101 Okey', subtitle: 'Serilerini aç, stratejini konuştur.', tag: 'Strateji', icon: '▦' },
]

const sampleTiles = [
  ['3', 'red'], ['4', 'red'], ['5', 'red'], ['8', 'blue'], ['8', 'black'], ['8', 'orange'], ['11', 'blue']
] as const

function App() {
  const [activeGame, setActiveGame] = useState<GameKey>('okey')
  const [activeNav, setActiveNav] = useState('Keşfet')
  const [menuOpen, setMenuOpen] = useState(false)
  const [notice, setNotice] = useState('')
  const invite = () => {
    const query = new URLSearchParams(location.search)
    const code = query.get('masa') ?? ''
    const kind: GameKey = query.get('oyun') === '101' ? '101' : 'okey'
    return /^[A-Z0-9]{6}$/.test(code) ? { kind, online: { code, stake: 100 } as Online | null } : null
  }
  const [table, setTable] = useState(invite)
  // Ana sayfadan /okey/?oyun=101 ile gelince doğrudan o oyunun lobisi açılır.
  const [lobby, setLobby] = useState<GameKey | null>(() => {
    const query = new URLSearchParams(location.search)
    if (query.get('masa')) return null
    const wanted = query.get('oyun')
    return wanted === '101' || wanted === 'okey' ? wanted : null
  })

  const chooseGame = (key: GameKey) => {
    setActiveGame(key)
    setLobby(key)
  }
  const exitTable = () => {
    history.replaceState(null, '', location.pathname)
    setTable(null)
  }

  if (table) return <Table kind={table.kind} online={table.online} onExit={exitTable} />

  return (
    <div className="app-shell">
      <aside className={`sidebar ${menuOpen ? 'sidebar-open' : ''}`}>
        <a className="brand" href="/" aria-label="Ana sayfa">
          <span className="brand-mark"><span>O</span></span>
          <span>OKEY<span className="brand-light">ARENA</span><small>OYUNUN YENİ ADRESİ</small></span>
        </a>
        <div className="side-label">MENÜ</div>
        <nav className="side-nav">
          {[
            { label: 'Ana sayfa', icon: Home },
            { label: 'Keşfet', icon: Sparkles },
            { label: 'Oyunlar', icon: Gamepad2 },
            { label: 'Turnuvalar', icon: Trophy },
            { label: 'Arkadaşlar', icon: Users },
            { label: 'Mesajlar', icon: MessageCircle },
          ].map(({ label, icon: Icon }) => (
            <button key={label} className={activeNav === label ? 'nav-item selected' : 'nav-item'} onClick={() => { if (label === 'Ana sayfa') { location.href = '/'; return } setActiveNav(label); setMenuOpen(false) }}>
              <Icon size={18} /><span>{label}</span>{label === 'Mesajlar' && <i className="nav-dot" />}
            </button>
          ))}
        </nav>
        <div className="side-label side-label-spaced">KİŞİSEL</div>
        <nav className="side-nav">
          <button className="nav-item" onClick={() => setNotice('Profil alanı geliştirme aşamasında.')}><Crown size={18} /><span>Profilim</span></button>
          <button className="nav-item" onClick={() => setNotice('Ödüller alanı geliştirme aşamasında.')}><Gift size={18} /><span>Ödüller</span></button>
          <button className="nav-item" onClick={() => setNotice('Geçmiş oyunlar alanı geliştirme aşamasında.')}><History size={18} /><span>Oyun geçmişi</span></button>
        </nav>
        <div className="sidebar-bottom">
          <div className="help-card"><div className="help-icon"><CircleHelp size={18} /></div><strong>Yardıma mı ihtiyacın var?</strong><p>Oyunlar ve platform hakkında merak ettiklerin.</p><button onClick={() => setNotice('Yardım merkezi yakında burada olacak.')}>Yardım merkezi <ArrowRight size={14} /></button></div>
          <div className="sidebar-foot"><ShieldCheck size={14} /> Güvenli ve adil oyun deneyimi</div>
        </div>
      </aside>

      {menuOpen && <button className="mobile-scrim" aria-label="Menüyü kapat" onClick={() => setMenuOpen(false)} />}

      <main className="main-area">
        <header className="topbar">
          <button className="mobile-menu" aria-label="Menüyü aç" onClick={() => setMenuOpen(true)}><Menu /></button>
          <div className="breadcrumb">Ana sayfa <span>/</span> <b>{activeNav}</b></div>
          <div className="top-actions">
            <button className="icon-button search-button" aria-label="Ara" onClick={() => setNotice('Arama özelliği yakında açılacak.')}><Search size={18} /></button>
            <button className="icon-button notification-button" aria-label="Bildirimler" onClick={() => setNotice('Yeni bildirimin yok.')}><Bell size={18} /><i /></button>
            <div className="top-divider" />
            <button className="profile-chip" onClick={() => setNotice('Misafir hesabıyla geziniyorsun. Kayıt ve giriş yakında açılacak.')}><span className="avatar">M</span><span className="profile-name">Misafir oyuncu<small>Hesap oluştur</small></span><ChevronDown size={15} /></button>
          </div>
        </header>

        <div className="content">
          <section className="welcome-row">
            <div><div className="eyebrow"><Sparkles size={14} /> ARENAYA HOŞ GELDİN</div><h1>Oyunun keyfi, <em>burada.</em></h1><p>Favori oyununu seç, masanı bul ve eğlenceye katıl.</p></div>
            <div className="welcome-actions"><div className="online-pill"><span /> Canlı oyuncu verisi bekleniyor</div><button className="primary-button" onClick={() => chooseGame(activeGame)}>Hemen oyna <ArrowRight size={17} /></button></div>
          </section>

          <section className="hero-panel">
            <div className="hero-copy"><div className="hero-kicker"><span /> OKEY ARENA DENEYİMİ</div><h2>Her el yeni bir<br /><em>heyecan.</em></h2><p>Arkadaşlarınla buluş, yeni rakiplerle tanış. Okey ve 101 keyfi tek arenada.</p><button className="hero-button" onClick={() => document.getElementById('games')?.scrollIntoView({ behavior: 'smooth' })}>Oyunları keşfet <ArrowRight size={16} /></button><div className="hero-stats"><div><strong>2</strong><span>Oyun modu</span></div><i /><div><strong>7/24</strong><span>Oyun keyfi</span></div><i /><div><strong>∞</strong><span>Eğlence</span></div></div></div>
            <div className="table-art" aria-label="Okey taşları illüstrasyonu"><div className="table-glow" /><div className="table-ring ring-one" /><div className="table-ring ring-two" /><div className="tile-rack"><div className="rack-label">ŞANSLI ELİNİ BUL</div><div className="tiles">{sampleTiles.map(([number, color], index) => <div className={`tile tile-${color}`} key={index}><b>{number}</b><small>●</small></div>)}</div><div className="rack-shadow" /></div><div className="floating-chip chip-top"><Star size={13} fill="currentColor" /> Şans senden yana</div><div className="floating-chip chip-bottom"><Gem size={14} /> Arena ruhu</div></div>
            <div className="hero-orb orb-one" /><div className="hero-orb orb-two" />
          </section>

          <section className="games-section" id="games">
            <div className="section-heading"><div><div className="eyebrow">SENİN MASAN, SENİN KURALLARIN</div><h2>Oyununu seç</h2><p>Bir oyun seç ve arenadaki yerini al.</p></div><button className="text-button" onClick={() => setActiveNav('Oyunlar')}>Tüm oyunlar <ArrowRight size={15} /></button></div>
            <div className="game-grid">
              {games.map((game, index) => <button key={game.key} className={`game-card game-${game.key} ${activeGame === game.key ? 'game-active' : ''}`} onClick={() => chooseGame(game.key)}>
                <div className="game-card-top"><span className="game-symbol">{game.icon}</span><span className="game-tag">{game.tag}</span></div>
                <div className="game-card-content"><h3>{game.name}</h3><p>{game.subtitle}</p><div className="game-card-foot"><span><i />Online masa · Bota karşı</span><span className="round-arrow"><ArrowRight size={17} /></span></div></div>
                {index === 0 && <div className="mini-tile mini-one">7</div>}{index === 1 && <div className="mini-tile mini-two">10</div>}
              </button>)}
            </div>
          </section>

          <section className="lower-grid">
            <div className="feature-panel"><div className="feature-icon"><Users size={20} /></div><div><span className="eyebrow">BİRLİKTE DAHA GÜZEL</span><h3>Arkadaşlarınla aynı masada buluş.</h3><p>Özel odalar, davetler ve canlı sohbet özellikleriyle oyun keyfini paylaş.</p><button onClick={() => setNotice('Arkadaş sistemi geliştirme aşamasında.')}>Sosyal özellikleri keşfet <ArrowRight size={15} /></button></div><div className="feature-decoration">✦</div></div>
            <div className="rank-panel"><div className="rank-head"><div><span className="eyebrow">REKABETİN ADRESİ</span><h3>Arena sıralaması</h3></div><Trophy size={21} /></div><div className="rank-empty"><div className="rank-cup"><Trophy size={22} /></div><strong>Zirve seni bekliyor</strong><p>Oyunlara katıl, puanlarını topla ve liderlik tablosunda yerini al.</p></div></div>
          </section>
          <footer><span>© 2026 Okey Arena</span><span>Adil oyun · Saygı · Eğlence</span><button onClick={() => setNotice('Gizlilik ve kullanım koşulları hazırlanıyor.')}>Gizlilik ve koşullar</button></footer>
        </div>
      </main>
      {lobby && <Lobby kind={lobby} onClose={() => setLobby(null)} onPlay={(online) => { if (online) history.replaceState(null, '', `?oyun=${lobby}&masa=${online.code}`); setTable({ kind: lobby, online }); setLobby(null) }} />}
      {notice && <div className="toast" role="status">{notice}<button aria-label="Bildirimi kapat" onClick={() => setNotice('')}><X size={15} /></button></div>}
    </div>
  )
}


export default App
