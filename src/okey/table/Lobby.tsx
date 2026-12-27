import { useEffect, useState } from 'react'
import type { Kind } from '../shared/match'
import { DAILY_BONUS, STAKES, type Profile } from '../shared/protocol'
import { playerName, playerToken, setPlayerName, tableCode } from './player'
import type { Online } from './useTable'
import './lobby.css'
import SalonBrowser from '../../site/SalonBrowser'
import AccountButton from '../../site/AccountButton'

export default function Lobby({ kind, onPlay, onClose }: { kind: Kind; onPlay: (online: Online | null) => void; onClose: () => void }) {
  const [name, setName] = useState(playerName)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [top, setTop] = useState<Profile[]>([])
  const [offline, setOffline] = useState(false)

  const load = async (path: string) => {
    const response = await fetch(path, { method: 'POST', body: JSON.stringify({ token: playerToken(), name: playerName() }) })
    if (!response.ok) throw new Error()
    setProfile(await response.json())
  }
  useEffect(() => {
    load('/api/okey/profile').then(async () => setTop(await (await fetch('/api/okey/leaderboard')).json())).catch(() => setOffline(true))
  }, [])

  const rename = (value: string) => { setName(value); setPlayerName(value.trim() || 'Oyuncu') }

  return (
    <div className="lobi" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()}>
        <h2>{kind === '101' ? '101 Okey' : 'Klasik Okey'} <button onClick={onClose}>✕</button></h2>
        <div className="lobi-ust"><label>Adın <input value={name} maxLength={16} onChange={(e) => rename(e.target.value)} /></label><AccountButton compact /></div>
        {profile && <p className="cip">🪙 {profile.chips.toLocaleString('tr-TR')} çip
          {profile.bonusReady && <button onClick={() => void load('/api/okey/bonus')}>Günlük +{DAILY_BONUS}</button>}</p>}
        <h3>Salonlar</h3>
        {offline ? <p>Online sunucuya ulaşılamıyor.</p> : <SalonBrowser game={kind} dark onSit={(code, salon) => onPlay({ code, stake: salon.stake })} />}
        <h3>Arkadaşınla özel masa aç</h3>
        {offline ? <p>Online sunucuya ulaşılamıyor. Bilgisayara karşı oynayabilirsin.</p> : <div className="bahis">
          {STAKES.map((stake) => <button key={stake} disabled={!profile || profile.chips < stake} onClick={() => onPlay({ code: tableCode(), stake })}>🪙 {stake}<small>kazanan {stake * 4}</small></button>)}
        </div>}
        <button className="bot" onClick={() => onPlay(null)}>Bilgisayara karşı oyna</button>
        {top.length > 0 && <><h3>Liderlik</h3><ol>{top.map((p, i) => <li key={i}><span>{p.name}</span><b>{p.chips.toLocaleString('tr-TR')}</b></li>)}</ol></>}
        <p className="not">Çipler yalnızca oyun içidir; satın alınamaz, paraya çevrilemez.</p>
      </div>
    </div>
  )
}
