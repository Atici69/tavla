import { useState } from 'react'
import { t as tx } from '../i18n'
import type { MessageKey } from '../i18n/tr'
import Table from './table/Table'
import Lobby from './table/Lobby'
import type { Online } from './table/useTable'
import type { TableRules } from './shared/match'
import SiteBar from '../site/SiteBar'
import RewardsPanel from '../site/RewardsPanel'
import WeeklyBoard from '../site/WeeklyBoard'
import Snow from '../site/Snow'
import { useProfile } from '../site/profile'
import { usePresence } from '../site/FriendsPanel'
import './page.css'

type GameKey = 'okey' | '101'

const games: { key: GameKey; name: MessageKey; subtitle: MessageKey }[] = [
  { key: 'okey', name: 'oyun.okey', subtitle: 'ok.okeyAlt' },
  { key: '101', name: 'oyun.101', subtitle: 'ok.101Alt' },
]

function App() {
  const query = new URLSearchParams(location.search)
  const [game, setGame] = useState<GameKey>(query.get('oyun') === '101' ? '101' : 'okey')
  const [quick] = useState(() => query.get('hemen') === '1')
  const api = useProfile()
  usePresence(query.get('oyun') === '101' ? '101' : 'okey')
  const invite = () => {
    const code = query.get('masa') ?? ''
    const kind: GameKey = query.get('oyun') === '101' ? '101' : 'okey'
    return /^[A-Z0-9]{6}$/.test(code) ? { kind, online: { code, stake: 100 } as Online | null, rules: {} as TableRules } : null
  }
  const [table, setTable] = useState(invite)

  const exitTable = () => {
    history.replaceState(null, '', `${location.pathname}?oyun=${table?.kind ?? game}`)
    setTable(null)
    void api.refresh()
  }
  const choose = (key: GameKey) => { setGame(key); history.replaceState(null, '', `?oyun=${key}`) }

  if (table) return <Table kind={table.kind} online={table.online} rules={table.rules} onExit={exitTable} />

  return (
    <div className="okey-sayfa">
      <Snow />
      <SiteBar page={game} chips={api.profile?.chips} />
      <main className="okey-icerik">
        <div className="oyun-sekme" role="tablist">
          {games.map((g) => (
            <button key={g.key} role="tab" aria-selected={game === g.key} className={game === g.key ? 'secili' : ''} onClick={() => choose(g.key)}>
              <b>{tx(g.name)}</b><small>{tx(g.subtitle)}</small>
            </button>
          ))}
        </div>
        <Lobby key={game} kind={game} chips={api.profile?.chips ?? null} autoQuick={quick}
          onPlay={(online, rules) => { if (online) history.replaceState(null, '', `?oyun=${game}&masa=${online.code}`); setTable({ kind: game, online, rules }) }} />
        <section className="blok"><h2>{tx('ui.odullerin')}</h2><RewardsPanel api={api} /></section>
        <section className="blok"><WeeklyBoard /></section>
      </main>
      <footer className="okey-alt">{tx('ui.altBilgi')} · <a href="/gizlilik.html">{tx('ui.gizlilik')}</a></footer>
    </div>
  )
}

export default App
