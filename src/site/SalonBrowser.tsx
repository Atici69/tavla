import { useEffect, useState } from 'react'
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
            <b>{v.salon.name}</b>
            <small>{v.salon.stake ? `🪙 ${v.salon.stake}` : v.salon.note} · {v.players ? `${v.players} oyuncu` : 'masalar hazır'}</small>
          </button>
        ))}
      </div>
      {offline && <p className="salon-not">Salon bilgisi alınamadı, masalar boş görünebilir.</p>}
      <div className="masa-izgara">
        {current.tables.map((t, i) => {
          const full = t.players.length >= t.seats
          return (
            <div key={t.code} className={`salon-masa${t.players.length ? ' dolu' : ''}`}>
              <div className="masa-bas"><b>Masa {i + 1}</b><small>{t.players.length ? (t.playing ? 'Oyunda' : 'Bekliyor') : bots ? 'Hazır' : 'Rakip bekliyor'}</small></div>
              <ul className={`koltuklar k${t.seats}`}>
                {Array.from({ length: t.seats }, (_, s) => <li key={s} className={t.players[s] ? 'oturan' : ''}>{t.players[s] ?? (bots ? '🤖 Bilgisayar' : 'Boş koltuk')}</li>)}
              </ul>
              <button disabled={full} onClick={() => onSit(t.code, current.salon)}>{full ? 'Dolu' : t.players.length ? 'Masaya otur' : bots ? 'Otur, başla' : 'Masayı aç'}</button>
            </div>
          )
        })}
      </div>
      {game !== 'tavla' && <p className="salon-not">Boş koltuklarda bilgisayar oynar; otur, el kaldığı yerden devam etsin.</p>}
    </div>
  )
}
