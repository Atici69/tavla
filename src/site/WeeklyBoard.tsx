import { useEffect, useState } from 'react'
import './rewards.css'

/** Okey, 101 ve tavla için ortak haftalık sıralama. */
export default function WeeklyBoard() {
  const [data, setData] = useState<{ week: string; top: { name: string; points: number }[] } | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    fetch('/api/okey/haftalik').then((r) => (r.ok ? r.json() : Promise.reject(new Error()))).then((d) => setData(d as { week: string; top: { name: string; points: number }[] })).catch(() => setFailed(true))
  }, [])
  if (failed) return null
  return (
    <div className="haftalik">
      <h3>🏆 Haftanın en iyileri</h3>
      <p className="odul-not">Okey, 101 ve Tavla birlikte: oynanan el 1, kazanılan el 3 puan. Her pazartesi sıfırlanır.</p>
      {!data ? <p className="odul-not">Yükleniyor…</p>
        : data.top.length === 0 ? <p>Bu hafta henüz puan alan yok. Bir el oyna, listenin başına sen geç.</p>
          : <ol>{data.top.map((row, i) => <li key={i}><span>{i < 3 ? ['🥇', '🥈', '🥉'][i] : `${i + 1}.`} {row.name}</span><b>{row.points}</b></li>)}</ol>}
    </div>
  )
}
