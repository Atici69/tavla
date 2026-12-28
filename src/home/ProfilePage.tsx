import { useEffect } from 'react'
import SiteBar from '../site/SiteBar'
import PlayerCard from '../site/PlayerCard'
import WeeklyBoard from '../site/WeeklyBoard'
import { NotesBell } from '../site/FriendsPanel'
import { useProfile } from '../site/profile'
import { t } from '../i18n'

/** Oyuncu profili: istatistikler, rozetler, son maçlar ve haftalık sıralama. Ana sayfada yalnızca kısa özet durur. */
export default function ProfilePage() {
  const api = useProfile()
  useEffect(() => { document.title = `${t('profil.baslik')} · Ultra Oyun` }, [])
  return (
    <div className="home">
      <div className="orbs" aria-hidden="true"><i /><i /><i /><i /></div>
      <SiteBar page="profil" chips={api.profile?.chips} />
      <main>
        <section className="blok" id="profil">
          <h2>{t('profil.baslik')}</h2>
          <PlayerCard />
        </section>
        <section className="blok"><WeeklyBoard /></section>
        <p className="profil-geri"><a href="/">{t('hm.anaSayfa')}</a></p>
      </main>
      <NotesBell />
      <footer className="foot">{t('ui.altBilgi')} · <a href="/gizlilik.html">{t('ui.gizlilik')}</a></footer>
    </div>
  )
}
