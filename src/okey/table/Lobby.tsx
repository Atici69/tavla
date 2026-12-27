import { useEffect, useRef, useState } from 'react'
import type { Kind, TableRules } from '../shared/match'
import { STAKES } from '../shared/protocol'
import { playerName, setPlayerName, tableCode } from './player'
import type { Online } from './useTable'
import './lobby.css'
import SalonBrowser from '../../site/SalonBrowser'
import { quickPick, salonView } from '../../site/salons'

type View = ReturnType<typeof salonView>

/** Okey / 101 lobisi: hemen oyna, salonlar, özel masa ve bilgisayara karşı oyun. */
const readRule = (key: string, fallback: boolean) => { try { const v = localStorage.getItem(key); return v === null ? fallback : v === '1' } catch { return fallback } }
const saveRule = (key: string, value: boolean) => { try { localStorage.setItem(key, value ? '1' : '0') } catch { /* gizli sekme */ } }

export default function Lobby({ kind, chips, autoQuick, onPlay: play }: { kind: Kind; chips: number | null; autoQuick?: boolean; onPlay: (online: Online | null, rules: TableRules) => void }) {
  const [folding, setFolding] = useState(() => readRule('101-katlamali', false))
  const [assisted, setAssisted] = useState(() => readRule('101-yardimli', true))
  const [partners, setPartners] = useState(() => readRule('101-esli', false))
  const rules: TableRules = kind === '101' ? { folding, assisted, partners } : {}
  const onPlay = (online: Online | null) => play(online ? { ...online, rules } : null, rules)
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
      {kind === '101' && <div className="kurallar">
        <div className="secim" role="group" aria-label="Katlama">
          <button className={!folding ? 'secili' : ''} onClick={() => { setFolding(false); saveRule('101-katlamali', false) }}>Katlamasız<small>Herkes 101 ile açar</small></button>
          <button className={folding ? 'secili' : ''} onClick={() => { setFolding(true); saveRule('101-katlamali', true) }}>Katlamalı<small>Sonraki, en yüksek açılıştan fazlasıyla açar</small></button>
        </div>
        <div className="secim" role="group" aria-label="Yardım">
          <button className={assisted ? 'secili' : ''} onClick={() => { setAssisted(true); saveRule('101-yardimli', true) }}>Yardımlı<small>Istaka sayacı, per puanları, işlenebilir taş uyarısı</small></button>
          <button className={!assisted ? 'secili' : ''} onClick={() => { setAssisted(false); saveRule('101-yardimli', false) }}>Yardımsız<small>Sayaç yok; hatalı açış 101 ceza</small></button>
        </div>
        <div className="secim" role="group" aria-label="Takım">
          <button className={!partners ? 'secili' : ''} onClick={() => { setPartners(false); saveRule('101-esli', false) }}>Tek<small>Herkes kendi için oynar</small></button>
          <button className={partners ? 'secili' : ''} onClick={() => { setPartners(true); saveRule('101-esli', true) }}>Eşli<small>Karşındaki oyuncu takım arkadaşın</small></button>
        </div>
        <p className="odul-not">Kurallar senin açtığın masada geçerli. Dolu bir masaya oturursan o masanın kuralı geçerli olur.</p>
      </div>}
      <details className="nasil">
        <summary>📖 {kind === '101' ? '101 Okey' : 'Okey'} nasıl oynanır?</summary>
        {kind === '101' ? <ul>
          <li>Herkese 21 taş dağıtılır, ilk oyuncu 22 taşla başlar ve bir taş atar.</li>
          <li>Sıran gelince ortadan ÇEK ya da soldaki oyuncunun attığı taşı AL. Sonra bir taş at.</li>
          <li>Seri (aynı renk, ardışık: 4-5-6) ve per (farklı renk, aynı sayı: 7-7-7) diz. Taşların sayıları toplanır.</li>
          <li>El açmak için perlerin toplamı en az 101 olmalı ya da en az 5 çift gerekir. Katlamalı masada sonraki açan, en yüksek açılıştan fazlasıyla açar.</li>
          <li>Açtıktan sonra elindeki taşları masadaki perlere işleyebilirsin. Elindeki son taşı atan eli bitirir.</li>
          <li>El sonunda elinde kalan taşların toplamı ceza yazılır; hiç açmayan 202 ceza alır. Düşük puan iyidir.</li>
          <li>Göstergenin bir üstü okeydir (★ yerine geçer), sahte okey göstergenin sayısını taşır.</li>
        </ul> : <ul>
          <li>Herkese 14 taş dağıtılır, ilk oyuncu 15 taşla başlar ve bir taş atar.</li>
          <li>Sıran gelince ortadan ÇEK ya da soldaki oyuncunun attığı taşı AL. Sonra bir taş at.</li>
          <li>Seri (aynı renk, ardışık: 4-5-6) ve per (farklı renk, aynı sayı: 7-7-7) diz.</li>
          <li>14 taşın hepsi seri ve perlerden oluşunca 15. taşı atarak eli bitirirsin. 7 çiftle de bitirilebilir.</li>
          <li>Göstergenin bir üstü okeydir ve her taşın yerine geçer. Okeyle bitirmek daha çok puan getirir.</li>
          <li>"Seri diz" ve "Çift diz" düğmeleri ıstakanı senin için düzenler.</li>
        </ul>}
      </details>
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
