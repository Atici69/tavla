import { useEffect, useRef, useState } from 'react'
import type { Kind } from '../shared/match'
import { STAKES } from '../shared/protocol'
import { playerName, setPlayerName, tableCode } from './player'
import type { Online } from './useTable'
import './lobby.css'
import SalonBrowser from '../../site/SalonBrowser'
import { quickPick, salonView } from '../../site/salons'

type View = ReturnType<typeof salonView>

/** Okey / 101 lobisi: hemen oyna, salonlar, özel masa ve bilgisayara karşı oyun. */
export default function Lobby({ kind, chips, autoQuick, onPlay }: { kind: Kind; chips: number | null; autoQuick?: boolean; onPlay: (online: Online | null) => void }) {
  const [name, setName] = useState(playerName)
  const [finding, setFinding] = useState(false)
  const [problem, setProblem] = useState('')
  const started = useRef(false)

  const rename = (value: string) => { setName(value); setPlayerName(value.trim() || 'Oyuncu') }

  const playNow = async () => {
    setFinding(true); setProblem('')
    try {
      const response = await fetch(`/api/salonlar/${kind}`)
      if (!response.ok) throw new Error()
      const pick = quickPick(await response.json() as View[], chips ?? 0)
      if (!pick) throw new Error()
      onPlay({ code: pick.code, stake: pick.salon.stake })
    } catch {
      setProblem('Masa bulunamadı. Bilgisayara karşı oynayabilir ya da birazdan tekrar deneyebilirsin.')
      setFinding(false)
    }
  }
  useEffect(() => {
    if (!autoQuick || started.current || chips === null) return
    started.current = true
    void playNow()
  }, [autoQuick, chips])

  return (
    <section className="lobi-sayfa">
      <div className="lobi-ust">
        <label>Masadaki adın <input value={name} maxLength={16} onChange={(e) => rename(e.target.value)} /></label>
        <button className="hemen-dugme" disabled={finding || chips === null} onClick={() => void playNow()}>{finding ? 'Masa aranıyor…' : '▶ Hemen oyna'}</button>
      </div>
      {problem && <p className="lobi-uyari">{problem}</p>}
      <h3>Salonlar</h3>
      <SalonBrowser game={kind} onSit={(code, salon) => onPlay({ code, stake: salon.stake })} />
      <div className="lobi-alt">
        <div>
          <h3>Arkadaşınla özel masa</h3>
          <p>Masayı aç, "Davet et" ile linki gönder. Boş koltuklarda bilgisayar oynar.</p>
          <div className="bahis">
            {STAKES.map((stake) => <button key={stake} disabled={chips === null || chips < stake} onClick={() => onPlay({ code: tableCode(), stake })}>🪙 {stake}<small>kazanan {stake * 4}</small></button>)}
          </div>
        </div>
        <div>
          <h3>Bilgisayara karşı</h3>
          <p>Çip harcamadan alıştırma yap. Bu modda süre ödülü ve görevler sayılmaz.</p>
          <button className="bot" onClick={() => onPlay(null)}>Bilgisayara karşı oyna</button>
        </div>
      </div>
    </section>
  )
}
