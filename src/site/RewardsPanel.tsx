import { useState } from 'react'
import { formatNumber, t } from '../i18n'
import type { MessageKey } from '../i18n/tr'
import { WHEEL } from './rewards'
import type { ProfileApi } from './profile'
import './rewards.css'

const tl = (n: number) => formatNumber(n)
const QUEST_KEY: Record<string, MessageKey> = { el3: 'rw.q.el3', kazan1: 'rw.q.kazan1', dk10: 'rw.q.dk10' }

/** Günlük bonus, çark, görevler, seviye ve (dönemindeyse) yılbaşı hediyesi. */
export default function RewardsPanel({ api }: { api: ProfileApi }) {
  const { profile, offline } = api
  const [turn, setTurn] = useState(0)
  const [spinning, setSpinning] = useState(false)
  const [won, setWon] = useState<number | null>(null)
  const [busy, setBusy] = useState('')

  if (offline && !profile) return <p className="odul-not">{t('rw.yuklenemedi')}</p>
  if (!profile) return <div className="oduller yukleniyor" aria-busy="true" />

  const act = async (name: string, run: () => Promise<unknown>) => { setBusy(name); await run(); setBusy('') }
  const spin = async () => {
    if (spinning) return
    setSpinning(true); setWon(null)
    const data = await api.spin()
    const index = data?.prize ?? null
    if (index === null) { setSpinning(false); return }
    const slice = 360 / WHEEL.length
    // Çark, kazanılan dilim tepedeki oka gelecek şekilde döner.
    setTurn((t) => t - (t % 360) + 360 * 5 + (360 - (index * slice + slice / 2)))
    setTimeout(() => { setSpinning(false); setWon(WHEEL[index].chips) }, 3200)
  }
  const level = profile.level ?? 1
  const xp = profile.xp ?? 0
  const pct = Math.min(100, Math.round(((xp - profile.levelFrom) / Math.max(1, profile.levelTo - profile.levelFrom)) * 100))

  return (
    <div className="oduller">
      <div className="odul-kart bonus">
        <h3>{t('rw.bonus')}</h3>
        {profile.bonusReady
          ? <><p>{t('rw.bonusHazir', { n: `+${tl(profile.bonusNext)}` })}</p>
            <button disabled={busy === 'bonus'} onClick={() => void act('bonus', api.bonus)}>{t('rw.bonusAl', { n: tl(profile.bonusNext) })}</button></>
          : <><p>{t('rw.bonusAldin', { streak: profile.streak ? t('rw.gun', { n: profile.streak }) : '', n: `+${tl(profile.bonusNext)}` })}</p>
            <button disabled>{t('rw.yarinGel')}</button></>}
      </div>

      <div className="odul-kart cark-kart">
        <h3>{t('rw.cark')}</h3>
        <div className="cark-alan">
          <div className="cark-ok" />
          <div className="cark" style={{ transform: `rotate(${turn}deg)` }}>
            {WHEEL.map((w, i) => <span key={i} style={{ transform: `rotate(${i * (360 / WHEEL.length) + 180 / WHEEL.length}deg)` }}><b>{w.chips >= 1000 ? t('rw.binKisa', { n: w.chips / 1000 }) : w.chips}</b></span>)}
          </div>
        </div>
        {won !== null && <p className="cark-sonuc">{t('rw.carkKazandin', { n: tl(won) })}</p>}
        <button disabled={!profile.wheelReady || spinning} onClick={() => void spin()}>{spinning ? t('rw.donuyor') : profile.wheelReady ? t('rw.cevir') : t('rw.yarinCevir')}</button>
      </div>

      <div className="odul-kart gorev">
        <h3>{t('rw.gorevler')}</h3>
        <ul>
          {profile.quests.map((q) => (
            <li key={q.id} className={q.done ? 'bitti' : ''}>
              <span>{q.done ? '✓ ' : ''}{QUEST_KEY[q.id] ? t(QUEST_KEY[q.id]) : q.title}</span><b>+{tl(q.reward)}</b>
              <i style={{ width: `${(q.progress / q.goal) * 100}%` }} />
            </li>
          ))}
        </ul>
        <p className="odul-not">{t('rw.gorevNot')}</p>
      </div>

      <div className="odul-kart seviye">
        <h3>{t('rw.seviye', { n: level })}</h3>
        <div className="xp"><i style={{ width: `${pct}%` }} /></div>
        <p>{t('rw.seviyeIlerleme', { a: tl(xp - profile.levelFrom), b: tl(profile.levelTo - profile.levelFrom), next: level + 1, chips: `+${tl((level + 1) * 500)}` })}</p>
        <p className="odul-not">{t('rw.seviyeNot')}</p>
      </div>

      {profile.newYear.theme && (
        <div className="odul-kart yilbasi">
          <h3>{t('rw.yilbasi')}</h3>
          {profile.newYear.claimed
            ? <p>{t('rw.hediyeAldin')}</p>
            : profile.newYear.giftOpen
              ? <><p>{t('rw.hediyeAcik', { n: `+${tl(profile.newYear.chips)}` })}</p><button disabled={busy === 'gift'} onClick={() => void act('gift', api.gift)}>{t('rw.hediyeAl')}</button></>
              : <p>{t('rw.hediyeNot', { n: `+${tl(profile.newYear.chips)}` })}</p>}
        </div>
      )}
    </div>
  )
}
