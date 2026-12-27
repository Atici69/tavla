import { useEffect, useRef, useState } from 'react'
import { t as tx } from '../../i18n'
import type { Kind, TableRules } from '../shared/match'
import { STAKES } from '../shared/protocol'
import { playerName, setPlayerName, tableCode } from './player'
import type { Online } from './useTable'
import './lobby.css'
import SalonBrowser from '../../site/SalonBrowser'
import { quickPick, salonView } from '../../site/salons'

type View = ReturnType<typeof salonView>
const HOW_101 = ['ob.101.1', 'ob.101.2', 'ob.101.3', 'ob.101.4', 'ob.101.5', 'ob.101.6', 'ob.101.7'] as const
const HOW_OKEY = ['ob.ok.1', 'ob.ok.2', 'ob.ok.3', 'ob.ok.4', 'ob.ok.5', 'ob.ok.6'] as const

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
      setProblem(tx('ob.bulunamadi'))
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
        <label>{tx('ob.adin')} <input value={name} maxLength={16} onChange={(e) => rename(e.target.value)} /></label>
        <button className="hemen-dugme" disabled={finding || chips === null} onClick={() => void playNow()}>{finding ? tx('ob.aranıyor') : tx('ob.hemen')}</button>
      </div>
      {problem && <p className="lobi-uyari">{problem}</p>}
      {kind === '101' && <div className="kurallar">
        <div className="secim" role="group" aria-label={tx('ob.katlama')}>
          <button className={!folding ? 'secili' : ''} onClick={() => { setFolding(false); saveRule('101-katlamali', false) }}>{tx('ok.katlamasiz')}<small>{tx('ob.katlamasizNot')}</small></button>
          <button className={folding ? 'secili' : ''} onClick={() => { setFolding(true); saveRule('101-katlamali', true) }}>{tx('ok.katlamali')}<small>{tx('ob.katlamaliNot')}</small></button>
        </div>
        <div className="secim" role="group" aria-label={tx('ob.yardim')}>
          <button className={assisted ? 'secili' : ''} onClick={() => { setAssisted(true); saveRule('101-yardimli', true) }}>{tx('ok.yardimli')}<small>{tx('ob.yardimliNot')}</small></button>
          <button className={!assisted ? 'secili' : ''} onClick={() => { setAssisted(false); saveRule('101-yardimli', false) }}>{tx('ok.yardimsiz')}<small>{tx('ob.yardimsizNot')}</small></button>
        </div>
        <div className="secim" role="group" aria-label={tx('ob.takim')}>
          <button className={!partners ? 'secili' : ''} onClick={() => { setPartners(false); saveRule('101-esli', false) }}>{tx('ob.tek')}<small>{tx('ob.tekNot')}</small></button>
          <button className={partners ? 'secili' : ''} onClick={() => { setPartners(true); saveRule('101-esli', true) }}>{tx('ob.esli')}<small>{tx('ob.esliNot')}</small></button>
        </div>
        <p className="odul-not">{tx('ob.kuralNot')}</p>
      </div>}
      <details className="nasil">
        <summary>{tx('ob.nasil', { game: kind === '101' ? '101 Okey' : 'Okey' })}</summary>
        <ul>{(kind === '101' ? HOW_101 : HOW_OKEY).map((key) => <li key={key}>{tx(key)}</li>)}</ul>
      </details>
      <h3>{tx('ob.salonlar')}</h3>
      <SalonBrowser game={kind} onSit={(code, salon) => onPlay({ code, stake: salon.stake })} />
      <div className="lobi-alt">
        <div>
          <h3>{tx('ob.ozelMasa')}</h3>
          <p>{tx('ob.ozelNot')}</p>
          <div className="bahis">
            {STAKES.map((stake) => <button key={stake} disabled={chips === null || chips < stake} onClick={() => onPlay({ code: tableCode(), stake })}>🪙 {stake}<small>{tx('ob.kazanan', { n: stake * 4 })}</small></button>)}
          </div>
        </div>
        <div>
          <h3>{tx('ob.bilgisayar')}</h3>
          <p>{tx('ob.bilgisayarNot')}</p>
          <button className="bot" onClick={() => onPlay(null)}>{tx('ob.bilgisayarOyna')}</button>
        </div>
      </div>
    </section>
  )
}
