import { useEffect, useState } from 'react'

/** Sunucudaki server/monitor.ts MonitorData ile aynı biçim. */
export interface MonitorData {
  at: number
  online: { total: number; byPlace: Record<string, number> }
  tables: { game: string; name: string; code: string; players: number; seats: number; bots: number; playing: boolean; spectators: number; salon: string | null; at: number }[]
  summary: { openTables: number; playingTables: number; realSeated: number; botSeats: number; spectators: number; waiting: number }
  errors: { place: string; message: string; n: number; last: number }[]
  errorsToday: number
  complaints: { open: number; latest: { id: string; targetName: string | null; reason: string; at: number }[] }
  today: { newPlayers: number; activePlayers: number; matches: number; matchesByGame: Record<string, number> }
  traffic: { source: string; campaign: string; ziyaret: number; oyun: number }[]
  days: { day: string; newPlayers: number; activePlayers: number; matches: number; ziyaret: number; oyun: number }[]
  db: boolean
}

const PLACE_NAMES: Record<string, string> = { merkez: 'Ana sayfa', okey: 'Okey', '101': '101 Okey', tavla: 'Tavla', oyunlar: 'Diğer oyunlar' }
const GAME_NAMES: Record<string, string> = { okey: 'Okey', '101': '101 Okey', tavla: 'Tavla' }
const SOURCE_NAMES: Record<string, string> = { dogrudan: 'Doğrudan (adres yazarak / yer imi)', 'google-ads': 'Google Ads', facebook: 'Facebook', instagram: 'Instagram', google: 'Google arama' }
const REFRESH_MS = 10_000

export const ago = (at: number, now = Date.now()) => {
  const s = Math.max(0, Math.round((now - at) / 1000))
  if (s < 60) return `${s} sn önce`
  if (s < 3600) return `${Math.round(s / 60)} dk önce`
  return `${Math.round(s / 3600)} sa önce`
}
const percent = (part: number, whole: number) => (whole > 0 ? `%${Math.round((part / whole) * 100)}` : '-')
const shortDay = (day: string) => new Date(`${day}T12:00:00+03:00`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })

function Card({ label, value, note, tone }: { label: string; value: string | number; note?: string; tone?: 'ok' | 'warn' }) {
  return (
    <div className={`card${tone ? ` ${tone}` : ''}`}>
      <span>{label}</span>
      <b>{value}</b>
      {note && <small>{note}</small>}
    </div>
  )
}

/** Canlı izleme: 10 saniyede bir yenilenir, sekme arka plandayken durur. */
export default function Monitor({ adminKey }: { adminKey: string }) {
  const [data, setData] = useState<MonitorData | null>(null)
  const [error, setError] = useState('')
  const [paused, setPaused] = useState(false)

  useEffect(() => {
    let stop = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const load = async () => {
      if (document.hidden || paused) { timer = setTimeout(load, REFRESH_MS); return }
      try {
        const response = await fetch('/api/admin/canli', { headers: { Authorization: `Bearer ${adminKey}` } })
        if (!response.ok) throw new Error(response.status === 401 ? 'Parola yanlış' : `Veri alınamadı (${response.status})`)
        const next = (await response.json()) as MonitorData
        if (!stop) { setData(next); setError('') }
      } catch (err) {
        if (!stop) setError(err instanceof Error ? err.message : 'Veri alınamadı')
      }
      if (!stop) timer = setTimeout(load, REFRESH_MS)
    }
    void load()
    return () => { stop = true; clearTimeout(timer) }
  }, [adminKey, paused])

  if (!data) return <section><h2>Canlı izleme</h2><p className="hint">{error || 'Yükleniyor…'}</p></section>

  const { summary } = data
  const byGame = Object.entries(data.today.matchesByGame).sort((a, b) => b[1] - a[1])
  const maxDay = Math.max(1, ...data.days.map((d) => Math.max(d.ziyaret, d.newPlayers, d.matches)))
  const places = Object.entries(data.online.byPlace).sort((a, b) => b[1] - a[1])

  return (
    <div className="monitor">
      <div className="live-line">
        <span className={`dot${error || paused ? ' off' : ''}`} />
        <span>{error ? `Bağlantı sorunu: ${error}` : paused ? 'Duraklatıldı' : `Canlı · son güncelleme ${new Date(data.at).toLocaleTimeString('tr-TR')}`}</span>
        <button onClick={() => setPaused(!paused)}>{paused ? 'Devam et' : 'Duraklat'}</button>
      </div>

      <section>
        <h2>Şu an</h2>
        <div className="cards">
          <Card label="Çevrimiçi oyuncu" value={data.online.total} note="Son 2,5 dakikada sitede" />
          <Card label="Oyunda olan masa" value={summary.playingTables} note={`${summary.openTables} masa açık`} />
          <Card label="Masadaki gerçek oyuncu" value={summary.realSeated} />
          <Card label="Bilgisayar koltuğu" value={summary.botSeats} note="Gerçek oyuncu sayılmaz" />
          <Card label="Rakip bekleyen" value={summary.waiting} note="Tavla rastgele eşleşme" />
          <Card label="İzleyici" value={summary.spectators} />
          <Card label="Bugünkü hata" value={data.errorsToday} tone={data.errorsToday > 0 ? 'warn' : 'ok'} />
          <Card label="Açık şikâyet" value={data.complaints.open} tone={data.complaints.open > 0 ? 'warn' : 'ok'} />
        </div>
        {places.length > 0 && (
          <p className="chips">{places.map(([place, n]) => <span key={place}>{PLACE_NAMES[place] ?? place}: <b>{n}</b></span>)}</p>
        )}
      </section>

      <section>
        <h2>Açık masalar</h2>
        {data.tables.length === 0 ? <p className="hint">Şu an açık masa yok.</p> : (
          <div className="scroll">
            <table>
              <thead><tr><th>Oyun</th><th>Masa</th><th>Durum</th><th>Gerçek oyuncu</th><th>Bilgisayar</th><th>İzleyici</th><th>Son hareket</th></tr></thead>
              <tbody>
                {data.tables.map((t) => (
                  <tr key={`${t.game}:${t.code}`}>
                    <td>{t.name || GAME_NAMES[t.game] || t.game}</td>
                    <td>{t.salon ? `${t.salon} · ` : ''}<code>{t.code}</code></td>
                    <td>{t.playing ? <span className="tag ok">Oyunda</span> : <span className="tag">Bekliyor</span>}</td>
                    <td>{t.players} / {t.seats}</td>
                    <td>{t.bots > 0 ? `🤖 ${t.bots}` : '-'}</td>
                    <td>{t.spectators || '-'}</td>
                    <td>{ago(t.at, data.at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {data.db ? (
        <>
          <section>
            <h2>Bugün</h2>
            <div className="cards">
              <Card label="Yeni oyuncu" value={data.today.newPlayers} />
              <Card label="Bugün giren oyuncu" value={data.today.activePlayers} />
              <Card label="Biten el" value={data.today.matches} note="Tarayıcıda bilgisayara karşı oynanan eller hariç" />
            </div>
            {byGame.length > 0 && <p className="chips">{byGame.map(([game, n]) => <span key={game}>{GAME_NAMES[game] ?? game}: <b>{n}</b></span>)}</p>}
          </section>

          <section>
            <h2>Reklam ve ziyaret kaynakları (son 7 gün)</h2>
            <p className="hint">
              Her tarayıcı günde bir kez sayılır. “Oyuna geçen”, oyun sayfasını açan ziyaretçidir. Reklam bağlantılarının sonuna
              {' '}<code>?utm_source=meta&amp;utm_campaign=aralik</code> gibi bir ek koyarsan kaynak ve kampanya burada ayrı satır olur.
              Google ve Facebook reklam tıklamaları ek olmadan da tanınır.
            </p>
            {data.traffic.length === 0 ? <p className="hint">Henüz sayım yok. Sayım bu sürüm yayına girdikten sonra başlar.</p> : (
              <div className="scroll">
                <table>
                  <thead><tr><th>Kaynak</th><th>Kampanya</th><th>Ziyaret</th><th>Oyuna geçen</th><th>Oran</th></tr></thead>
                  <tbody>
                    {data.traffic.map((r) => (
                      <tr key={`${r.source}:${r.campaign}`}>
                        <td>{SOURCE_NAMES[r.source] ?? r.source}</td>
                        <td>{r.campaign || '-'}</td>
                        <td>{r.ziyaret}</td>
                        <td>{r.oyun}</td>
                        <td>{percent(r.oyun, r.ziyaret)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section>
            <h2>Son 14 gün</h2>
            <div className="scroll">
              <table className="days">
                <thead><tr><th>Gün</th><th>Ziyaret</th><th>Yeni oyuncu</th><th>Biten el</th></tr></thead>
                <tbody>
                  {[...data.days].reverse().map((d) => (
                    <tr key={d.day}>
                      <td>{shortDay(d.day)}</td>
                      {([['ziyaret', d.ziyaret], ['yeni', d.newPlayers], ['el', d.matches]] as const).map(([k, n]) => (
                        <td key={k}><div className="bar"><i className={k} style={{ width: `${(n / maxDay) * 100}%` }} /><span>{n}</span></div></td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section>
            <h2>Hatalar (son 24 saat)</h2>
            <p className="hint">Sunucuda ve oyuncuların tarayıcısında oluşan beklenmeyen hatalar. Aynı hata tek satırda sayılır.</p>
            {data.errors.length === 0 ? <p className="hint">Hata yok.</p> : (
              <ul className="library errors">
                {data.errors.map((e) => (
                  <li key={`${e.place}:${e.message}`}>
                    <div>
                      <b>{e.message}</b>
                      <small>{e.place} · {e.n} kez · son {ago(e.last, data.at)}</small>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      ) : (
        <section><p className="hint">Veritabanı bağlı olmadığı için günlük sayılar, kaynaklar ve hatalar gösterilemiyor.</p></section>
      )}
    </div>
  )
}
