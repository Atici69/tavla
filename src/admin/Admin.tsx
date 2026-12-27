import { useEffect, useState, type ReactNode } from 'react'
import { DEFAULT_CONTENT, type Banner, type Shot, type SiteContent, type Video } from '../site/content'
import Monitor from './Monitor'

interface Media { id: string; type: string; size: number; name: string; url?: string }

const KEY = 'yonetim-anahtar'
const readKey = () => { try { return sessionStorage.getItem(KEY) ?? '' } catch { return '' } }
const writeKey = (value: string) => { try { if (value) sessionStorage.setItem(KEY, value); else sessionStorage.removeItem(KEY) } catch { /* gizli mod */ } }

async function call<T>(key: string, path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`/api/admin/${path}`, { ...init, headers: { ...(init.headers ?? {}), Authorization: `Bearer ${key}` } })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error((data as { error?: string }).error ?? `Hata ${response.status}`)
  return data as T
}

function move<T>(list: T[], index: number, step: number): T[] {
  const next = [...list]
  const target = index + step
  if (target < 0 || target >= next.length) return list
  ;[next[index], next[target]] = [next[target], next[index]]
  return next
}

function Row({ children, onUp, onDown, onRemove }: { children: ReactNode; onUp: () => void; onDown: () => void; onRemove: () => void }) {
  return (
    <div className="row">
      <div className="fields">{children}</div>
      <div className="tools">
        <button onClick={onUp} title="Yukarı">↑</button>
        <button onClick={onDown} title="Aşağı">↓</button>
        <button className="danger" onClick={onRemove} title="Sil">✕</button>
      </div>
    </div>
  )
}

function Field({ label, value, onChange, long }: { label: string; value: string; onChange: (v: string) => void; long?: boolean }) {
  return <label className="field"><span>{label}</span>{long ? <textarea value={value} onChange={(e) => onChange(e.target.value)} rows={2} /> : <input value={value} onChange={(e) => onChange(e.target.value)} />}</label>
}

function MediaField({ label, value, onChange, upload, accept }: { label: string; value: string; onChange: (v: string) => void; upload: (file: File) => Promise<string>; accept: string }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const isVideo = /\.(mp4|webm)$/i.test(value) || value.startsWith('https://www.youtube') || value.startsWith('https://youtu')
  return (
    <div className="field media">
      <span>{label}</span>
      <div className="media-line">
        <input value={value} onChange={(e) => onChange(e.target.value)} placeholder="/media/... veya https://..." />
        <label className="upload">{busy ? 'Yükleniyor…' : 'Dosya yükle'}
          <input type="file" accept={accept} hidden disabled={busy} onChange={async (e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (!file) return
            setBusy(true); setError('')
            try { onChange(await upload(file)) } catch (err) { setError(err instanceof Error ? err.message : 'Yüklenemedi') } finally { setBusy(false) }
          }} />
        </label>
      </div>
      {error && <small className="err">{error}</small>}
      {value && !isVideo && <img className="thumb" src={value} alt="" />}
    </div>
  )
}

interface Complaint { id: string; reporterName: string | null; targetName: string | null; target: string; reason: string; context: string; text: string; at: number; targetReports: number }
const REASON_NAMES: Record<string, string> = { kufur: 'Küfür', taciz: 'Taciz', hile: 'Hile', spam: 'Spam', diger: 'Diğer' }

/** Oyuncuların sohbetten gönderdiği şikâyetler ve tek tıkla veri yedeği. */
function Complaints({ adminKey }: { adminKey: string }) {
  const [list, setList] = useState<Complaint[] | null>(null)
  const [error, setError] = useState('')
  const refresh = () => call<Complaint[]>(adminKey, 'sikayetler').then(setList).catch((e: Error) => setError(e.message))
  useEffect(() => { void refresh() }, [])
  const close = async (id: string) => { await call(adminKey, `sikayetler/${id}/kapat`, { method: 'POST' }); await refresh() }
  const backup = async () => {
    const response = await fetch('/api/admin/yedek', { headers: { Authorization: `Bearer ${adminKey}` } })
    if (!response.ok) { setError('Yedek alınamadı.'); return }
    const url = URL.createObjectURL(await response.blob())
    const a = document.createElement('a')
    a.href = url; a.download = `ultra-oyun-yedek-${new Date().toISOString().slice(0, 10)}.json`; a.click()
    URL.revokeObjectURL(url)
  }
  return (
    <section>
      <h2>Şikâyetler</h2>
      <p className="hint">Oyuncuların masa sohbetinden gönderdiği şikâyetler. İnceledikten sonra kapat.</p>
      {error && <p className="msg">{error}</p>}
      {list === null ? <p className="hint">Yükleniyor…</p> : list.length === 0 ? <p className="hint">Açık şikâyet yok.</p> : (
        <ul className="library">
          {list.map((c) => (
            <li key={c.id}>
              <div>
                <b>{c.targetName ?? c.target} · {REASON_NAMES[c.reason] ?? c.reason}{c.targetReports > 1 ? ` · toplam ${c.targetReports} şikâyet` : ''}</b>
                <small>{new Date(c.at).toLocaleString('tr-TR')} · şikâyet eden: {c.reporterName ?? '?'} · masa: {c.context || '-'}</small>
                {c.text && <small>Mesaj: “{c.text}”</small>}
              </div>
              <button onClick={() => void close(c.id)}>Kapat</button>
            </li>
          ))}
        </ul>
      )}
      <h2>Yedek</h2>
      <p className="hint">Çip defteri, haftalık sıralama, profiller, hesaplar ve maç geçmişi tek dosya olarak iner.</p>
      <button className="add" onClick={() => void backup()}>Yedeği indir</button>
    </section>
  )
}

export default function Admin() {
  const [key, setKey] = useState(readKey)
  const [typed, setTyped] = useState('')
  const [content, setContent] = useState<SiteContent | null>(null)
  const [media, setMedia] = useState<Media[]>([])
  const [message, setMessage] = useState('')
  const [dirty, setDirty] = useState(false)
  const [tab, setTab] = useState<'canli' | 'icerik'>('canli')

  const edit = (next: SiteContent) => { setContent(next); setDirty(true) }
  const refreshMedia = (k = key) => call<Media[]>(k, 'media').then(setMedia).catch(() => { /* liste boş kalır */ })

  const login = async (k: string) => {
    setMessage('Giriş yapılıyor…')
    try {
      await call(k, 'check')
      writeKey(k); setKey(k)
      setContent(await call<SiteContent>(k, 'content'))
      await refreshMedia(k)
      setMessage('')
    } catch (error) {
      writeKey(''); setKey('')
      setMessage(error instanceof Error && error.message === 'ADMIN_KEY ayarlanmamış'
        ? 'Panel parolası henüz kurulmamış. Cloudflare panelinde tavla-site için ADMIN_KEY gizli değişkenini ekle.'
        : error instanceof Error ? error.message : 'Giriş yapılamadı')
    }
  }
  useEffect(() => { if (key) void login(key) }, [])

  const upload = async (file: File) => {
    const info = await call<Media>(key, 'media', { method: 'POST', body: file, headers: { 'Content-Type': file.type, 'X-File-Name': encodeURIComponent(file.name) } })
    await refreshMedia()
    return info.url ?? `/media/u/${info.id}`
  }
  const save = async () => {
    if (!content) return
    setMessage('Kaydediliyor…')
    try { setContent(await call<SiteContent>(key, 'content', { method: 'PUT', body: JSON.stringify(content), headers: { 'Content-Type': 'application/json' } })); setDirty(false); setMessage('Kaydedildi. Ana sayfa en geç yarım dakika içinde güncellenir.') }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Kaydedilemedi') }
  }
  const reset = async () => {
    if (!confirm('Ana sayfa içeriği ilk hâline dönsün mü? Yüklediğin dosyalar silinmez.')) return
    setContent(await call<SiteContent>(key, 'content', { method: 'DELETE' })); setDirty(false); setMessage('İlk hâline döndü.')
  }
  const removeMedia = async (id: string) => {
    if (!confirm('Bu dosya silinsin mi? Kullanıldığı yerde görünmez olur.')) return
    await call(key, `media/${id}`, { method: 'DELETE' }); await refreshMedia()
  }

  if (!key || !content) {
    return (
      <main className="login">
        <h1>Yönetim paneli</h1>
        <form onSubmit={(e) => { e.preventDefault(); void login(typed) }}>
          <input type="password" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Yönetici parolası" autoComplete="current-password" required />
          <button>Giriş</button>
        </form>
        {message && <p className="msg">{message}</p>}
        <p className="hint"><a href="/">‹ Siteye dön</a></p>
      </main>
    )
  }

  const setBanner = (i: number, patch: Partial<Banner>) => edit({ ...content, banners: content.banners.map((b, j) => (j === i ? { ...b, ...patch } : b)) })
  const setShot = (i: number, patch: Partial<Shot>) => edit({ ...content, shots: content.shots.map((s, j) => (j === i ? { ...s, ...patch } : s)) })
  const setVideo = (i: number, patch: Partial<Video>) => edit({ ...content, videos: content.videos.map((v, j) => (j === i ? { ...v, ...patch } : v)) })

  return (
    <div className="admin">
      <header>
        <h1>Yönetim paneli</h1>
        <nav>
          <a href="/" target="_blank" rel="noreferrer">Siteyi aç</a>
          <a href="/admin.html" target="_blank" rel="noreferrer">Maç sayacı</a>
          <button onClick={() => { writeKey(''); setKey(''); setContent(null) }}>Çıkış</button>
        </nav>
      </header>

      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'canli'} className={tab === 'canli' ? 'on' : ''} onClick={() => setTab('canli')}>Canlı izleme</button>
        <button role="tab" aria-selected={tab === 'icerik'} className={tab === 'icerik' ? 'on' : ''} onClick={() => setTab('icerik')}>Site içeriği{dirty ? ' •' : ''}</button>
      </div>

      {tab === 'canli' ? (
        <>
          <Monitor adminKey={key} />
          <Complaints adminKey={key} />
        </>
      ) : (<>
      <div className="savebar">
        <button className="primary" onClick={save} disabled={!dirty}>{dirty ? 'Değişiklikleri kaydet' : 'Kaydedildi'}</button>
        <button onClick={reset}>İlk hâline döndür</button>
        {message && <span className="msg">{message}</span>}
      </div>

      <section>
        <h2>Genel</h2>
        <Field label="Site adı" value={content.brand} onChange={(brand) => edit({ ...content, brand })} />
        <label className="field"><span>Kayan duyurular (her satır bir duyuru)</span>
          <textarea rows={4} value={content.ticker.join('\n')} onChange={(e) => edit({ ...content, ticker: e.target.value.split('\n') })} />
        </label>
      </section>

      <section>
        <h2>Bannerlar (üstteki büyük slayt)</h2>
        {content.banners.map((b, i) => (
          <Row key={i} onUp={() => edit({ ...content, banners: move(content.banners, i, -1) })} onDown={() => edit({ ...content, banners: move(content.banners, i, 1) })} onRemove={() => edit({ ...content, banners: content.banners.filter((_, j) => j !== i) })}>
            <MediaField label="Görsel" value={b.image} onChange={(image) => setBanner(i, { image })} upload={upload} accept="image/*" />
            <Field label="Başlık" value={b.title} onChange={(title) => setBanner(i, { title })} />
            <Field label="Açıklama" value={b.text} onChange={(text) => setBanner(i, { text })} long />
            <div className="pair">
              <Field label="Düğme yazısı" value={b.button} onChange={(button) => setBanner(i, { button })} />
              <Field label="Düğme bağlantısı" value={b.link} onChange={(link) => setBanner(i, { link })} />
            </div>
          </Row>
        ))}
        <button className="add" onClick={() => edit({ ...content, banners: [...content.banners, { image: '', title: 'Yeni banner', text: '', button: 'Hemen oyna', link: '/' }] })}>+ Banner ekle</button>
      </section>

      <section>
        <h2>Ekran görüntüleri (oyundan kareler)</h2>
        {content.shots.map((s, i) => (
          <Row key={i} onUp={() => edit({ ...content, shots: move(content.shots, i, -1) })} onDown={() => edit({ ...content, shots: move(content.shots, i, 1) })} onRemove={() => edit({ ...content, shots: content.shots.filter((_, j) => j !== i) })}>
            <MediaField label="Görsel" value={s.image} onChange={(image) => setShot(i, { image })} upload={upload} accept="image/*" />
            <Field label="Alt yazı" value={s.caption} onChange={(caption) => setShot(i, { caption })} />
          </Row>
        ))}
        <button className="add" onClick={() => edit({ ...content, shots: [...content.shots, { image: '', caption: '' }] })}>+ Görüntü ekle</button>
      </section>

      <section>
        <h2>Videolar</h2>
        <p className="hint">YouTube bağlantısı yapıştırabilirsin (önerilen) ya da 1,9 MB’a kadar MP4 yükleyebilirsin.</p>
        {content.videos.map((v, i) => (
          <Row key={i} onUp={() => edit({ ...content, videos: move(content.videos, i, -1) })} onDown={() => edit({ ...content, videos: move(content.videos, i, 1) })} onRemove={() => edit({ ...content, videos: content.videos.filter((_, j) => j !== i) })}>
            <Field label="Başlık" value={v.title} onChange={(title) => setVideo(i, { title })} />
            <MediaField label="Video (YouTube bağlantısı veya MP4)" value={v.url} onChange={(url) => setVideo(i, { url })} upload={upload} accept="video/mp4,video/webm" />
            <MediaField label="Kapak görseli (isteğe bağlı)" value={v.poster} onChange={(poster) => setVideo(i, { poster })} upload={upload} accept="image/*" />
          </Row>
        ))}
        <button className="add" onClick={() => edit({ ...content, videos: [...content.videos, { title: 'Yeni video', url: '', poster: '' }] })}>+ Video ekle</button>
      </section>

      <section>
        <h2>Yüklenen dosyalar</h2>
        {media.length === 0 ? <p className="hint">Henüz dosya yüklenmedi.</p> : (
          <ul className="library">
            {media.map((m) => (
              <li key={m.id}>
                {m.type.startsWith('image/') ? <img src={`/media/u/${m.id}`} alt="" /> : <span className="vid">🎬</span>}
                <div><b>{m.name || m.id}</b><small>{(m.size / 1024).toFixed(0)} KB · /media/u/{m.id}</small></div>
                <button onClick={() => void navigator.clipboard?.writeText(`/media/u/${m.id}`)}>Adresi kopyala</button>
                <button className="danger" onClick={() => void removeMedia(m.id)}>Sil</button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <p className="hint">Varsayılan içerik: {DEFAULT_CONTENT.banners.length} banner, {DEFAULT_CONTENT.shots.length} görüntü, {DEFAULT_CONTENT.videos.length} video (videolar panelden eklenir).</p>
      </>)}
    </div>
  )
}
