import { useState } from 'react'
import { WHEEL } from './rewards'
import type { ProfileApi } from './profile'
import './rewards.css'

const tl = (n: number) => n.toLocaleString('tr-TR')

/** Günlük bonus, çark, görevler, seviye ve (dönemindeyse) yılbaşı hediyesi. */
export default function RewardsPanel({ api }: { api: ProfileApi }) {
  const { profile, offline } = api
  const [turn, setTurn] = useState(0)
  const [spinning, setSpinning] = useState(false)
  const [won, setWon] = useState<number | null>(null)
  const [busy, setBusy] = useState('')

  if (offline && !profile) return <p className="odul-not">Ödüller şu an yüklenemedi. Sayfayı yenileyip tekrar dene.</p>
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
        <h3>🎁 Günlük bonus</h3>
        {profile.bonusReady
          ? <><p>Bugün <b>+{tl(profile.bonusNext)}</b> çip seni bekliyor. Her gün gelirsen artar.</p>
            <button disabled={busy === 'bonus'} onClick={() => void act('bonus', api.bonus)}>+{tl(profile.bonusNext)} çipi al</button></>
          : <><p>Bugünkü bonusu aldın{profile.streak ? ` (${profile.streak}. gün)` : ''}. Yarın <b>+{tl(profile.bonusNext)}</b>.</p>
            <button disabled>Yarın gel</button></>}
      </div>

      <div className="odul-kart cark-kart">
        <h3>🎡 Şans çarkı</h3>
        <div className="cark-alan">
          <div className="cark-ok" />
          <div className="cark" style={{ transform: `rotate(${turn}deg)` }}>
            {WHEEL.map((w, i) => <span key={i} style={{ transform: `rotate(${i * (360 / WHEEL.length) + 180 / WHEEL.length}deg)` }}><b>{w.chips >= 1000 ? `${w.chips / 1000}B` : w.chips}</b></span>)}
          </div>
        </div>
        {won !== null && <p className="cark-sonuc">+{tl(won)} çip kazandın! 🎉</p>}
        <button disabled={!profile.wheelReady || spinning} onClick={() => void spin()}>{spinning ? 'Dönüyor…' : profile.wheelReady ? 'Çarkı çevir' : 'Yarın tekrar çevir'}</button>
      </div>

      <div className="odul-kart gorev">
        <h3>✅ Günlük görevler</h3>
        <ul>
          {profile.quests.map((q) => (
            <li key={q.id} className={q.done ? 'bitti' : ''}>
              <span>{q.done ? '✓ ' : ''}{q.title}</span><b>+{tl(q.reward)}</b>
              <i style={{ width: `${(q.progress / q.goal) * 100}%` }} />
            </li>
          ))}
        </ul>
        <p className="odul-not">Online masalarda oynadıkça dolar, ödül kendiliğinden eklenir.</p>
      </div>

      <div className="odul-kart seviye">
        <h3>⭐ Seviye {level}</h3>
        <div className="xp"><i style={{ width: `${pct}%` }} /></div>
        <p>{tl(xp - profile.levelFrom)} / {tl(profile.levelTo - profile.levelFrom)} puan. Seviye {level + 1} olunca <b>+{tl((level + 1) * 500)}</b> çip.</p>
        <p className="odul-not">Oynanan el 10, kazanılan el 30 puan.</p>
      </div>

      {profile.newYear.theme && (
        <div className="odul-kart yilbasi">
          <h3>🎄 Yılbaşı hediyesi</h3>
          {profile.newYear.claimed
            ? <p>Hediyeni aldın. Mutlu yıllar! 🎉</p>
            : profile.newYear.giftOpen
              ? <><p><b>+{tl(profile.newYear.chips)}</b> çip yılbaşı hediyesi açık.</p><button disabled={busy === 'gift'} onClick={() => void act('gift', api.gift)}>Hediyeyi al</button></>
              : <p>31 Aralık ve 1 Ocak'ta giren herkese <b>+{tl(profile.newYear.chips)}</b> çip.</p>}
        </div>
      )}
    </div>
  )
}
