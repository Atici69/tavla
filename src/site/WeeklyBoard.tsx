import { useEffect, useState } from 'react'
import { t } from '../i18n'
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
      <h3>{t('wb.baslik')}</h3>
      <p className="odul-not">{t('wb.not')}</p>
      {!data ? <p className="odul-not">{t('ui.yukleniyor')}</p>
        : data.top.length === 0 ? <p>{t('wb.bos')}</p>
          : <ol>{data.top.map((row, i) => <li key={i}><span>{i < 3 ? ['🥇', '🥈', '🥉'][i] : `${i + 1}.`} {row.name}</span><b>{row.points}</b></li>)}</ol>}
    </div>
  )
}
