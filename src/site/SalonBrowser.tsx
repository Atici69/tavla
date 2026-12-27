import { useEffect, useState } from 'react'
import { t, t as tr } from '../i18n'
import { salonName, salonNote } from './salonText'
import { salonsFor, salonView, type Salon, type SalonGame, type TableInfo } from './salons'
import './salon.css'

type View = ReturnType<typeof salonView>

/** Salon seç, masaları gör, boş koltuğa otur. Doluluk birkaç saniyede bir yenilenir. */
export default function SalonBrowser({ game, onSit, dark }: { game: SalonGame; onSit: (code: string, salon: Salon) => void; dark?: boolean }) {
  const [views, setViews] = useState<View[]>(() => salonsFor(game).map((s) => salonView(s, [] as TableInfo[])))
  const [active, setActive] = useState(salonsFor(game)[0].id)
  const [offline, setOffline] = useState(false)

  useEffect(() => {
    let alive = true
    const load = () => fetch(`/api/salonlar/${game}`)
      .then((r) => (r.ok ? r.json() as Promise<View[]> : Promise.reject(new Error())))
      .then((data) => { if (alive) { setViews(data); setOffline(false) } })
      .catch(() => { if (alive) setOffline(true) })
    void load()
    const timer = window.setInterval(load, 5000)
    return () => { alive = false; window.clearInterval(timer) }
  }, [game])

  const current = views.find((v) => v.salon.id === active) ?? views[0]
  // Okey ve 101'de boş koltukta bilgisayar oynar; bunu açıkça gösteririz.
  const bots = game !== 'tavla'
  return (
    <div className={`salonlar${dark ? ' koyu' : ''}`}>
      <div className="salon-sekme" role="tablist">
        {views.map((v) => (
          <button key={v.salon.id} role="tab" aria-selected={v.salon.id === current.salon.id} className={v.salon.id === current.salon.id ? 'secili' : ''} onClick={() => setActive(v.salon.id)}>
            <b>{salonName(v.salon)}</b>
            <small>{v.salon.stake ? `🪙 ${v.salon.stake}` : salonNote(v.salon)} · {v.players ? t('sl.oyuncu', { n: v.players }) : t('sl.masalarHazir')}</small>
          </button>
        ))}
      </div>
      {offline && <p className="salon-not">{t('sl.alinamadi')}</p>}
      <div className="masa-izgara">
        {current.tables.map((t, i) => {
          const full = t.players.length >= t.seats
          return (
            <div key={t.code} className={`salon-masa${t.players.length ? ' dolu' : ''}`}>
              <div className="masa-bas"><b>{tr('sl.masa', { n: i + 1 })}</b><small>{t.players.length ? (t.playing ? tr('sl.oyunda') : tr('sl.bekliyor')) : bots ? tr('sl.hazir') : tr('sl.rakipBekliyor')}</small></div>
              <ul className={`koltuklar k${t.seats}`}>
                {Array.from({ length: t.seats }, (_, s) => <li key={s} className={t.players[s] ? 'oturan' : ''}>{t.players[s] ?? (bots ? tr('sl.bilgisayar') : tr('sl.bosKoltuk'))}</li>)}
              </ul>
              <button disabled={full} onClick={() => onSit(t.code, current.salon)}>{full ? tr('sl.dolu') : t.players.length ? tr('sl.masayaOtur') : bots ? tr('sl.oturBasla') : tr('sl.masayiAc')}</button>
            </div>
          )
        })}
      </div>
      {game !== 'tavla' && <p className="salon-not">{t('sl.botNot')}</p>}
    </div>
  )
}
