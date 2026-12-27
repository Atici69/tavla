import { useEffect, useRef } from 'react'

const CLIENT = import.meta.env.VITE_ADSENSE_CLIENT as string | undefined
const SLOTS = {
  lobi: import.meta.env.VITE_AD_SLOT_LOBBY as string | undefined,
  oyun: import.meta.env.VITE_AD_SLOT_GAME as string | undefined,
}

/** AdSense display unit. Shows a labelled placeholder until the publisher IDs are configured. */
export default function AdSlot({ place }: { place: keyof typeof SLOTS }) {
  const slot = SLOTS[place]
  const pushed = useRef(false)
  useEffect(() => {
    if (!CLIENT || !slot || pushed.current) return
    pushed.current = true
    if (!document.querySelector('script[data-ads]')) {
      const script = document.createElement('script')
      script.async = true
      script.dataset.ads = '1'
      script.crossOrigin = 'anonymous'
      script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${CLIENT}`
      document.head.appendChild(script)
    }
    const w = window as unknown as { adsbygoogle?: unknown[] }
    ;(w.adsbygoogle = w.adsbygoogle || []).push({})
  }, [slot])

  // Reklam hesabı bağlanana kadar boş kutu gösterilmez.
  if (!CLIENT || !slot) return null
  return (
    <aside className="ad" aria-label="Reklam">
      <small>REKLAM</small>
      {CLIENT && slot
        ? <ins className="adsbygoogle" style={{ display: 'block' }} data-ad-client={CLIENT} data-ad-slot={slot} data-ad-format="auto" data-full-width-responsive="true" />
        : <div className="ad-empty">Reklam alanı</div>}
    </aside>
  )
}
