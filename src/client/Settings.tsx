import { useEffect } from 'react'
import { BOARD_THEMES, DICE_STYLES, updateSettings, useSettings } from './settings'
import { playSound } from './sound'

function Toggle({ on, label, onChange }: { on: boolean; label: string; onChange: (on: boolean) => void }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} className="anahtar" onClick={() => onChange(!on)} />
}

/** Ses, animasyon, tahta ve zar teması. Ayarlar bu tarayıcıda saklanır. */
export default function SettingsSheet({ onClose }: { onClose: () => void }) {
  const s = useSettings()
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [onClose])
  return (
    <div className="perde" onClick={onClose}>
      <section className="sayfa-alt" role="dialog" aria-modal="true" aria-label="Ayarlar" onClick={(e) => e.stopPropagation()}>
        <div className="bolum-basligi"><h2>Ayarlar</h2><button className="ikon-dugme" onClick={onClose} aria-label="Kapat">✕</button></div>
        <div className="ayar-satiri">
          <div><b>Ses efektleri</b><small>Zar, pul ve kırma sesleri</small></div>
          <Toggle on={s.sound} label="Ses efektleri" onChange={(sound) => { updateSettings({ sound }); if (sound) playSound('dice') }} />
        </div>
        <div className="ayar-satiri">
          <div><b>Animasyonlar</b><small>Kapalıyken zar ve geçişler anında görünür</small></div>
          <Toggle on={s.motion} label="Animasyonlar" onChange={(motion) => updateSettings({ motion })} />
        </div>
        <div className="ayar-satiri" style={{ display: 'block' }}>
          <b>Tahta</b>
          <div className="secim-izgara" role="radiogroup" aria-label="Tahta teması">
            {BOARD_THEMES.map((t) => (
              <button key={t.id} role="radio" aria-checked={s.board === t.id} onClick={() => updateSettings({ board: t.id })}>
                <span className={`ornek-tahta ${t.id}`} aria-hidden />{t.name}
              </button>
            ))}
          </div>
        </div>
        <div className="ayar-satiri" style={{ display: 'block' }}>
          <b>Zar</b>
          <div className="secim-izgara" role="radiogroup" aria-label="Zar görünümü">
            {DICE_STYLES.map((d) => (
              <button key={d.id} role="radio" aria-checked={s.dice === d.id} onClick={() => updateSettings({ dice: d.id })}>
                <span className={`ornek-zar ${d.id}`} aria-hidden>⚅</span>{d.name}
              </button>
            ))}
          </div>
        </div>
      </section>
    </div>
  )
}
