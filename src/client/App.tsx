import { useState } from 'react'
import AdSlot from './AdSlot'
import Learn from './Learn'
import Online from './Online'
import Solo from './Solo'
import { load, roomCode, save } from './storage'

const codeFromUrl = () => new URLSearchParams(location.search).get('oda')?.toUpperCase().match(/^[A-Z2-9]{6}$/)?.[0] ?? ''

type Screen = { kind: 'home' } | { kind: 'solo' } | { kind: 'learn' } | { kind: 'online'; code: string; create: boolean }

export default function App() {
  const [name, setName] = useState(() => load('tavla-name'))
  const [invite, setInvite] = useState(codeFromUrl)
  const [screen, setScreen] = useState<Screen>(() => {
    // A refresh (or the phone reloading the tab) goes straight back to the seat.
    const code = codeFromUrl()
    return code && load('tavla-room') === code ? { kind: 'online', code, create: false } : { kind: 'home' }
  })

  const home = () => { save('tavla-room', ''); history.replaceState(null, '', '/'); setInvite(''); setScreen({ kind: 'home' }) }
  const play = (code: string, create: boolean) => { save('tavla-name', name); setScreen({ kind: 'online', code, create }) }

  return (
    <div className="app">
      <button className="logo" onClick={home}>⚄ TAVLA</button>
      {screen.kind === 'solo' && <Solo onExit={home} />}
      {screen.kind === 'learn' && <Learn onExit={home} />}
      {screen.kind === 'online' && <Online code={screen.code} create={screen.create} name={name || 'Oyuncu'} onExit={home} />}
      {screen.kind === 'home' && (
        <main className="stack-page">
          <section className="panel center hero">
            <h1>{invite ? 'Arkadaşın seni masaya çağırdı' : <>Linki gönder,<br /><em>tavlayı aç.</em></>}</h1>
            <p>Üyelik yok, indirme yok.</p>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={20} placeholder="Adın" aria-label="Adın" />
            {invite
              ? <button className="gold big" onClick={() => play(invite, false)}>Masaya otur</button>
              : <>
                  <button className="gold big" onClick={() => play(roomCode(), true)}>Arkadaşınla oyna</button>
                  <button className="ghost" onClick={() => setScreen({ kind: 'solo' })}>Bilgisayara karşı oyna</button>
                </>}
          </section>
          <button className="ghost" onClick={() => setScreen({ kind: 'learn' })}>🎬 Tavla bilmiyorum, öğret</button>
          <AdSlot place="lobi" />
          <footer>Gerçek parayla bahis yoktur. · <a href="/gizlilik.html">Gizlilik</a></footer>
        </main>
      )}
    </div>
  )
}
