import AccountButton from './AccountButton'
import './sitebar.css'

type Page = 'home' | 'okey' | '101' | 'tavla' | 'oyunlar'

/** Üç oyunda ve ana sayfada aynı üst şerit. */
export default function SiteBar({ page, chips }: { page: Page; chips?: number | null }) {
  const link = (key: Page, href: string, label: string) => <a href={href} className={page === key ? 'secili' : ''}>{label}</a>
  return (
    <header className="site-bar">
      <a className="site-brand" href="/"><span className="site-mark">U</span><span>Ultra Oyun</span></a>
      <nav>
        {link('okey', '/okey/?oyun=okey', 'Okey')}
        {link('101', '/okey/?oyun=101', '101')}
        {link('tavla', '/tavla/', 'Tavla')}
        {link('oyunlar', '/oyunlar/', 'Diğer oyunlar')}
      </nav>
      <div className="site-sag">
        {typeof chips === 'number' && <span className="site-cip" title="Çip bakiyen">🪙 {chips.toLocaleString('tr-TR')}</span>}
        <AccountButton compact />
      </div>
    </header>
  )
}
