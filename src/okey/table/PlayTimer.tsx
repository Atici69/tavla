import { useEffect, useRef, useState } from 'react'
import { nextTier } from '../../site/playtime'
import type { PlayInfo } from '../shared/protocol'

const clock = (ms: number) => {
  const s = Math.ceil(ms / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** Masanın üstünde süre ödülü sayacı. Asıl süre sunucuda sayılır; burada yalnızca geri sayım gösterilir. */
export default function PlayTimer({ play }: { play: PlayInfo | null }) {
  const [now, setNow] = useState(() => Date.now())
  const got = useRef({ at: Date.now(), ms: 0 })
  const opened = useRef(Date.now())
  const [toast, setToast] = useState(0)

  useEffect(() => { if (play) got.current = { at: Date.now(), ms: play.ms } }, [play?.ms, play?.tier])
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t) }, [])
  useEffect(() => {
    if (!play?.award || play.awardAt < opened.current - 5000) return
    setToast(play.award)
    const t = setTimeout(() => setToast(0), 4500)
    return () => clearTimeout(t)
  }, [play?.awardAt])

  if (!play) return null
  const next = nextTier({ ms: got.current.ms, tier: play.tier })
  const left = next ? Math.max(0, next.leftMs - (now - got.current.at)) : 0
  return (
    <div className="sure-odulu" title="Masada oynadıkça çip kazanırsın; süre her gün sıfırlanır.">
      {next
        ? <><span>⏱ {left > 0 ? clock(left) : 'Hamle yap'}</span><b>🪙 {next.chips.toLocaleString('tr-TR')}</b></>
        : <span>Bugünkü tüm süre ödüllerini aldın 🏆</span>}
      {toast > 0 && <em className="odul-bildirim">+{toast.toLocaleString('tr-TR')} çip bakiyene eklendi 🎉</em>}
    </div>
  )
}
