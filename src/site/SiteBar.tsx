import AccountButton from './AccountButton'
import { formatNumber, LOCALES, locale, setLocale, t, type Locale } from '../i18n'
import './sitebar.css'

type Page = 'home' | 'okey' | '101' | 'tavla' | 'oyunlar' | 'profil'

/** Bütün oyunlarda ve ana sayfada aynı üst şerit; dil seçimi de burada. */
export default function SiteBar({ page, chips }: { page: Page; chips?: number | null }) {
  const link = (key: Page, href: string, label: string) => <a href={href} className={page === key ? 'secili' : ''}>{label}</a>
  const change = (next: Locale) => { setLocale(next, true); location.reload() }
  return (
    <header className="site-bar">
      <a className="site-brand" href="/"><span className="site-mark">U</span><span>Ultra Oyun</span></a>
      <nav>
        {link('okey', '/okey/?oyun=okey', t('nav.okey'))}
        {link('101', '/okey/?oyun=101', t('nav.101'))}
        {link('tavla', '/tavla/', t('nav.tavla'))}
        {link('oyunlar', '/oyunlar/', t('nav.oyunlar'))}
        {link('profil', '/profil/', t('nav.profil'))}
      </nav>
      <div className="site-sag">
        <select className="site-dil" value={locale()} onChange={(e) => change(e.target.value as Locale)} aria-label={t('dil.sec')}>
          {LOCALES.map((l) => <option key={l.id} value={l.id}>{l.id.toUpperCase()} · {l.name}</option>)}
        </select>
        {typeof chips === 'number' && <span className="site-cip" title={t('nav.cip')}>🪙 {formatNumber(chips)}</span>}
        <AccountButton compact />
      </div>
    </header>
  )
}
