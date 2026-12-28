import { useEffect, useState } from 'react'
import { formatDate, t } from '../i18n'
import type { MessageKey } from '../i18n/tr'
import { AVATARS, joinPlatform, updateProfile, type PlatformProfile } from './platform'
import { xpForLevel } from './competition'

const GAME_KEYS = ['okey', '101', 'tavla'] as const
const ALL_GAMES = ['okey', '101', 'tavla', 'domino', 'kizma', 'emlak', 'satranc', 'dama', 'dorttas', 'reversi', 'sudoku', 'kelime']
const gameName = (game: string) => ALL_GAMES.includes(game) ? t(`oyun.${game}` as MessageKey) : game

/** Rozet kodu "okey-ilk-galibiyet" → "Klasik Okey · İlk galibiyet". */
function badgeName(badge: string) {
  const [game, ...rest] = badge.split('-')
  if (game === 'seviye') return t('rozet.seviye', { n: rest[0] })
  const key = `rozet.${rest.join('-')}` as MessageKey
  return `${gameName(game)} · ${t(key)}`
}

/** Profil sayfasındaki ortak profil kartı: avatar, ad, oyun istatistikleri, rozetler ve son maçlar. */
export default function PlayerCard() {
  const [profile, setProfile] = useState<PlatformProfile | null | undefined>(undefined)
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState('')
  const [avatar, setAvatar] = useState('')
  const [error, setError] = useState('')

  useEffect(() => { joinPlatform().then(setProfile) }, [])

  if (profile === undefined) return <div className="pcard muted">{t('profil.yukleniyor')}</div>
  if (profile === null) return <div className="pcard muted">{t('profil.hata')}</div>

  const forget = async () => {
    if (!window.confirm(t('profil.silOnay'))) return
    const r = await fetch('/api/platform/ben/sil', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ onay: 'SIL' }) })
    if (!r.ok) { setError((await r.json().catch(() => ({})) as { error?: string }).error ?? 'Silinemedi'); return }
    // Tarayıcıdaki oyun anahtarları da silinir; sayfa yenilenince yeni, boş bir misafir oyuncu açılır.
    for (const key of ['arena-token', 'tavla-token', 'tavla-name', 'arena-name']) { try { localStorage.removeItem(key) } catch { /* gizli sekme */ } }
    window.alert(t('profil.silindi'))
    location.href = '/'
  }
  const startEdit = () => { setName(profile.name); setAvatar(profile.avatar); setError(''); setEditing(true) }
  const save = async () => {
    const change: { name?: string; avatar?: string } = {}
    if (name.trim() !== profile.name) change.name = name
    if (avatar && avatar !== profile.avatar) change.avatar = avatar
    if (!Object.keys(change).length) { setEditing(false); return }
    const result = await updateProfile(change)
    if (result.error) { setError(result.error); return }
    setProfile(result.profile!)
    setEditing(false)
  }
  // Üç klasik oyun her zaman görünür; diğer oyunlar oynandıkça eklenir.
  const stats = [...GAME_KEYS.map((game) => profile.games.find((g) => g.game === game) ?? { game, played: 0, wins: 0 }), ...profile.games.filter((g) => !(GAME_KEYS as readonly string[]).includes(g.game))]
  const outcome = { win: t('profil.kazandi'), loss: t('profil.kaybetti'), draw: t('profil.berabere') }

  return (
    <div className="pcard">
      <div className="pcard-head">
        <span className="pcard-avatar" aria-hidden="true">{profile.avatar || profile.name.slice(0, 1).toLocaleUpperCase('tr')}</span>
        <div className="pcard-who">
          <b>{profile.name}</b>
          <small>{profile.signedIn ? t('profil.bagli') : t('profil.misafir')}</small>
          {profile.level !== undefined && <small className="pcard-level">⭐ {t('profil.seviye', { n: profile.level })} · {t('profil.xp', { xp: profile.xp ?? 0, next: xpForLevel(profile.level + 1) })}</small>}
        </div>
        {!editing && <button className="pcard-btn" onClick={startEdit}>{t('profil.duzenle')}</button>}
      </div>

      {editing && (
        <div className="pcard-edit">
          <label>{t('profil.ad')}<input value={name} maxLength={16} onChange={(e) => setName(e.target.value)} /></label>
          <div className="pcard-label">{t('profil.avatar')}</div>
          <div className="pcard-avatars" role="radiogroup" aria-label={t('profil.avatar')}>
            {AVATARS.map((a) => <button key={a} role="radio" aria-checked={avatar === a} className={avatar === a ? 'on' : ''} onClick={() => setAvatar(a)}>{a}</button>)}
          </div>
          {error && <p className="pcard-error" role="alert">{error}</p>}
          <div className="pcard-actions">
            <button className="pcard-btn primary" onClick={save}>{t('profil.kaydet')}</button>
            <button className="pcard-btn" onClick={() => setEditing(false)}>{t('profil.vazgec')}</button>
          </div>
        </div>
      )}

      <h3>{t('profil.oyunlar')}</h3>
      <div className="pcard-stats">
        {stats.map((s) => (
          <div key={s.game} className={`pcard-stat g-${s.game}`}>
            <b>{gameName(s.game)}</b>
            <span>{t('profil.oynanan', { n: s.played })}</span>
            <span>{t('profil.galibiyet', { n: s.wins })}</span>
          </div>
        ))}
      </div>
      {stats.every((s) => s.played === 0) && <p className="muted small">{t('profil.hic')}</p>}

      <h3>{t('profil.rozetler')}</h3>
      {profile.badges.length
        ? <div className="pcard-badges">{profile.badges.map((b) => <span key={b.badge} className="pcard-badge">🏅 {badgeName(b.badge)}</span>)}</div>
        : <p className="muted small">{t('profil.rozetYok')}</p>}

      {profile.recent.length > 0 && <>
        <h3>{t('profil.sonMaclar')}</h3>
        <ul className="pcard-recent">
          {profile.recent.slice(0, 5).map((m) => (
            <li key={m.id} className={`o-${m.outcome}`}><span>{gameName(m.game)}</span><b>{outcome[m.outcome]}</b><small>{formatDate(m.at)}</small></li>
          ))}
        </ul>
      </>}
      {!profile.signedIn && <p className="muted small">{t('profil.girisNotu')}</p>}
      <div className="pcard-privacy">
        <a className="pcard-btn" href="/api/platform/ben/veriler" download>{t('profil.indir')}</a>
        <button className="pcard-btn" onClick={() => void forget()}>{t('profil.sil')}</button>
        <a className="muted small" href="/gizlilik.html">Gizlilik</a>
      </div>
    </div>
  )
}
