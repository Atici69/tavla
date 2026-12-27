import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { t as tx } from '../../i18n'
import PlayTimer from './PlayTimer'
import { BUBBLE_MS, QUICK_EMOJI, QUICK_LINES, recentBySeat } from '../../site/chat'
import ChatModeration, { useBlocked } from '../../site/ChatModeration'
import InviteFriends from '../../site/InviteFriends'
import { arrangePairs, arrangeSeries, layout, rackGroups, syncSlots, placeAt, validMelds, type Slots } from '../shared/arrange'
import { evaluateMeld101, isPair101 } from '../games/101/engine'
import type { Tile } from '../games/okey/types'
import { teamScores, type Kind, type TableRules } from '../shared/match'
import { useTable, type Online } from './useTable'
import './table.css'


function Face({ tile, okey, small }: { tile: Tile; okey: Tile; small?: boolean }) {
  const real = !tile.isFakeJoker && tile.color === okey.color && tile.number === okey.number
  return (
    <span className={`tas ${tile.isFakeJoker ? 'sahte' : tile.color}${small ? ' kucuk' : ''}${real ? ' okey' : ''}`}>
      <b>{tile.isFakeJoker ? '★' : tile.number}</b><i />
    </span>
  )
}

export default function Table({ kind, online, rules, onExit }: { kind: Kind; online: Online | null; rules?: TableRules; onExit: () => void }) {
  const { view, names, pids, chat, play, totals, deadline, error, status, send, say, next } = useTable(kind, online, rules)
  const blocked = useBlocked(Boolean(online))
  const [scoresOpen, setScoresOpen] = useState(false)
  // Tur süresi çubuğu: sıradaki oyuncunun kalan süresi (yalnız online, yalnız insan sırasında anlamlı).
  const [tick, setTick] = useState(() => Date.now())
  useEffect(() => {
    if (!deadline) return
    const timer = window.setInterval(() => setTick(Date.now()), 500)
    return () => window.clearInterval(timer)
  }, [deadline])
  const [warn, setWarn] = useState<string | null>(null)
  const [cols, setCols] = useState(() => (window.innerWidth < 700 ? 13 : 16))
  const [slots, setSlots] = useState<Slots>([])
  const [selected, setSelected] = useState<string | null>(null)
  const [drag, setDrag] = useState<{ id: string; x: number; y: number } | null>(null)
  const [autoLay, setAutoLay] = useState(true)
  const [chatOpen, setChatOpen] = useState(false)
  const [seen, setSeen] = useState(0)
  const [text, setText] = useState('')
  const [muted, setMuted] = useState<number[]>([])
  const press = useRef<{ id: string; x: number; y: number; moved: boolean } | null>(null)
  // Ortadan ya da yandan çekilen taş: hangi yığından, istenirse hangi yuvaya.
  const pilePress = useRef<{ pile: 'wall' | 'discard'; x: number; y: number; moved: boolean } | null>(null)
  const [pileDrag, setPileDrag] = useState<{ pile: 'wall' | 'discard'; x: number; y: number } | null>(null)
  const pendingSlot = useRef<number | null>(null)
  const prevHand = useRef<string[]>([])
  const [fresh, setFresh] = useState<string | null>(null)
  // Parmak yığının dışında kalkarsa sürükleme hayaleti ekranda asılı kalmasın.
  useEffect(() => {
    const clear = () => { if (!pilePress.current) setPileDrag(null) }
    window.addEventListener('pointerup', clear)
    return () => window.removeEventListener('pointerup', clear)
  }, [])

  useEffect(() => {
    const onResize = () => setCols(window.innerWidth < 700 ? 13 : 16)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  const handKey = view?.hand.map((t) => t.id).join() ?? ''
  useEffect(() => {
    if (!view) return
    const ids = view.hand.map((t) => t.id)
    const added = ids.filter((id) => !prevHand.current.includes(id))
    // Tek taş geldiyse (çekme), görünür olsun: vurgula ve seç; yığından yuvaya sürüklendiyse oraya koy.
    const drawn = prevHand.current.length > 0 && added.length === 1 && ids.length === prevHand.current.length + 1 ? added[0] : null
    prevHand.current = ids
    setSlots((current) => {
      const synced = syncSlots(current, view.hand, cols)
      const target = pendingSlot.current
      pendingSlot.current = null
      return drawn && target !== null ? placeAt(synced, drawn, target) : synced
    })
    setSelected(drawn)
    setFresh(drawn)
    setWarn(null)
    if (!drawn) return
    const timer = window.setTimeout(() => setFresh(null), 2500)
    return () => window.clearTimeout(timer)
  }, [handKey, cols])

  const lastChat = chat[chat.length - 1]?.at ?? 0
  useEffect(() => { if (chatOpen) setSeen(lastChat) }, [chatOpen, lastChat])
  // Sohbet balonları birkaç saniye görünür; saat yalnızca yeni mesaj varken işler.
  const [clock, setClock] = useState(() => Date.now())
  useEffect(() => {
    setClock(Date.now())
    if (!lastChat || Date.now() - lastChat > BUBBLE_MS) return
    const timer = setInterval(() => setClock(Date.now()), 1000)
    const stop = setTimeout(() => { clearInterval(timer); setClock(Date.now()) }, BUBBLE_MS + 200)
    return () => { clearInterval(timer); clearTimeout(stop) }
  }, [lastChat])

  const myTurn = !!view && !view.finished && view.turn === view.seat
  const is101 = view?.kind === '101'
  const amOpen = !!view && view.opened[view.seat]

  useEffect(() => {
    if (!autoLay || !view?.canLay) return
    const timer = window.setTimeout(() => send({ type: 'autoLay' }), 350)
    return () => window.clearTimeout(timer)
  }, [autoLay, view?.canLay, handKey])

  if (!view) {
    return <div className="masa masa-bos"><p>{status}</p><button onClick={onExit}>{tx('ok.lobiyeDon')}</button></div>
  }

  const byId = new Map(view.hand.map((t) => [t.id, t]))
  const groups = rackGroups(slots, view.hand, cols)
  const melds = is101 ? validMelds(groups, view.okey) : []
  const points = melds.reduce((sum, m) => sum + evaluateMeld101(m, view.okey, view.indicator).points, 0)
  const r = view.rules
  const assisted = !is101 || r?.assisted !== false
  const needPoints = r?.needPoints ?? 101
  const needPairs = r?.needPairs ?? 5
  // Yardımlı 101: her geçerli perin puanı ilk taşının üstünde; masadaki perlere eklenebilecek taşlar vurgulanır.
  const meldBadge = new Map<string, number>()
  if (is101 && assisted) for (const m of melds) meldBadge.set(m[0].id, evaluateMeld101(m, view.okey, view.indicator).points)
  const layable = new Set(is101 && assisted && amOpen
    ? view.hand.filter((t) => view.melds.some((m) => evaluateMeld101([...m.tiles, t], view.okey, view.indicator).valid)).map((t) => t.id)
    : [])
  // Yardımsızda açılacak perleri oyuncu kendisi dizer: 3 ve daha uzun her blok gönderilir, sunucu denetler.
  const openGroups = assisted ? melds : groups.filter((g) => g.length >= 3)
  const pairs = is101 ? groups.filter((g) => g.length === 2 && isPair101(g, view.okey)) : []
  const rel = (offset: number) => (view.seat + offset) % 4

  const moveTo = (id: string, slot: number) => setSlots((current) => placeAt(current, id, slot))

  const discard = (tileId: string) => {
    if (!myTurn || !view.hasDrawn) return
    if (layable.has(tileId) && warn !== tileId) { setWarn(tileId); return }
    setWarn(null)
    send({ type: 'discard', tileId })
  }

  const drop = (id: string, target: string) => {
    const [type, a, b] = target.split(':')
    if (type === 'slot') moveTo(id, Number(a))
    else if (type === 'discard') discard(id)
    else if (type === 'meld' && myTurn) send({ type: 'lay', tileId: id, target: Number(a), meld: Number(b) })
  }

  const down = (event: ReactPointerEvent, id: string) => {
    event.currentTarget.setPointerCapture(event.pointerId)
    press.current = { id, x: event.clientX, y: event.clientY, moved: false }
  }
  const move = (event: ReactPointerEvent) => {
    const p = press.current
    if (!p) return
    if (!p.moved && Math.hypot(event.clientX - p.x, event.clientY - p.y) < 8) return
    p.moved = true
    setDrag({ id: p.id, x: event.clientX, y: event.clientY })
  }
  const up = (event: ReactPointerEvent) => {
    const p = press.current
    press.current = null
    setDrag(null)
    if (!p) return
    if (p.moved) {
      const target = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-drop]')?.dataset.drop
      if (target) drop(p.id, target)
    } else if (selected && selected !== p.id) { moveTo(selected, slots.indexOf(p.id)); setSelected(null) }
    else setSelected(selected === p.id ? null : p.id)
  }

  const draw = (pile: 'wall' | 'discard') => send({ type: pile === 'wall' ? 'drawWall' : 'drawDiscard' })
  const pileHandlers = (pile: 'wall' | 'discard', enabled: boolean) => ({
    onPointerDown: (event: ReactPointerEvent) => {
      if (!enabled) return
      event.currentTarget.setPointerCapture(event.pointerId)
      pilePress.current = { pile, x: event.clientX, y: event.clientY, moved: false }
    },
    onPointerMove: (event: ReactPointerEvent) => {
      const p = pilePress.current
      if (!p) return
      if (!p.moved && Math.hypot(event.clientX - p.x, event.clientY - p.y) < 8) return
      p.moved = true
      setPileDrag({ pile, x: event.clientX, y: event.clientY })
    },
    onPointerUp: (event: ReactPointerEvent) => {
      const p = pilePress.current
      pilePress.current = null
      setPileDrag(null)
      if (!p) return
      if (p.moved) {
        const target = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-drop]')?.dataset.drop
        if (!target?.startsWith('slot:')) return
        pendingSlot.current = Number(target.split(':')[1])
      }
      draw(pile)
    },
    onPointerCancel: () => { pilePress.current = null; setPileDrag(null) },
    // Klavyeyle (Enter/Boşluk) basınca da çeker.
    onClick: (event: React.MouseEvent) => { if (event.detail === 0 && enabled) draw(pile) },
  })

  const arrange = (pairMode: boolean) => {
    const result = pairMode ? arrangePairs(view.hand, view.okey) : arrangeSeries(view.hand, view.okey, !is101, is101)
    setSlots(layout(result.groups, result.rest, cols))
    setSelected(null)
  }

  const hint = view.finished ? '' : !myTurn ? tx('ok.oynuyor', { who: names[view.turn] })
    : !view.hasDrawn ? (view.canTake ? tx('ok.cekAl') : tx('ok.cek'))
      : view.mustUse ? tx('ok.kullan')
        : fresh ? tx('ok.yeniTas') : tx('ok.at')

  // Bileşen değil düz işlev: her çizimde yeniden kurulmasın, sürükleme yarıda kesilmesin.
  const rakip = (seat: number, place: string) => (
    <div className={`rakip ${place}${view.turn === seat && !view.finished ? ' sirada' : ''}`}>
      <div className="etiket"><b>{names[seat]}{view.rules?.partners && seat === rel(2) ? tx('ok.esin') : ''}</b><small>{tx('ok.tas', { n: view.counts[seat] })}{view.opened[seat] ? tx('ok.acti') : ''}</small>{bubbles.get(seat) && <span className="balon">{bubbles.get(seat)}</span>}</div>
      <div className="arka-istaka">{Array.from({ length: Math.min(view.counts[seat], 15) }, (_, i) => <i key={i} />)}</div>
    </div>
  )

  // Her oyuncu taşını sağına atar; sıradaki oyuncu solundaki atığı alabilir.
  const atik = (seat: number, area: string) => {
    const tile = view.thrown[seat]
    const mineTarget = seat === view.seat
    const takeFrom = seat === rel(3)
    const face = tile ? <Face tile={tile} okey={view.okey} /> : <span className="yuva" />
    if (mineTarget) {
      return <button className={`atik ${area}${myTurn && view.hasDrawn ? ' hedef' : ''}`} data-drop="discard" disabled={!myTurn || !view.hasDrawn}
        onClick={() => { if (selected) discard(selected) }}>{face}<small>{myTurn && view.hasDrawn ? tx('ok.burayaAt') : tx('ok.attigin')}</small></button>
    }
    if (takeFrom) {
      return <button className={`atik al ${area}${view.canTake ? ' hedef' : ''}`} disabled={!view.canTake}
        {...pileHandlers('discard', view.canTake)}>{face}<small>{view.canTake ? tx('ok.al') : names[seat]}</small></button>
    }
    return <div className={`atik ${area}`}>{face}<small>{names[seat]}</small></div>
  }

  const unread = chat.filter((line) => line.at > seen && line.seat !== view.seat).length
  const hidden = (seat: number) => muted.includes(seat) || Boolean(pids[seat] && blocked.ids.has(pids[seat]!))
  const bubbles = recentBySeat(chat.filter((line) => !hidden(line.seat)), clock)

  return (
    <div className="masa">
      <header>
        <button onClick={onExit}>{tx('ok.lobi')}</button>
        <strong>{kind === '101' ? '101 OKEY' : 'OKEY'}{online && <small>{tx('ok.masa', { code: online.code })}</small>}</strong>
        {online && <PlayTimer play={play} />}
        {totals && totals.hands > 0 && <button className="puan-dugme" onClick={() => setScoresOpen(!scoresOpen)}>{tx('ok.puanlar')}</button>}
        {is101 && <span className="kural">{r?.folding ? tx('ok.katlamali') : tx('ok.katlamasiz')} · {assisted ? tx('ok.yardimli') : tx('ok.yardimsiz')}</span>}
        {is101 && assisted && !amOpen && <div className="sayac" aria-live="polite" title={tx('ok.acmakIcin', { p: needPoints, c: needPairs })}>
          <small>{tx('ok.istaka')}</small><b className={points >= needPoints ? 'yeter' : ''}>{points}</b><small>/ {needPoints}</small>
        </div>}
        {online ? <>
          <button onClick={() => {
            const link = `${location.origin}/okey/?oyun=${kind}&masa=${online.code}`
            if (navigator.share) void navigator.share({ url: link }).catch(() => {})
            else void navigator.clipboard?.writeText(link)
          }}>{tx('ok.davet')}</button>
          <button onClick={() => setChatOpen(!chatOpen)}>💬{unread > 0 && <em>{unread}</em>}</button>
          {online && <InviteFriends game={kind} code={online.code} />}
        </> : <button onClick={next}>{tx('ok.yeniEl')}</button>}
      </header>
      {deadline - tick > 3000 && !view.finished && <div className={`tur-suresi${view.turn === view.seat ? ' benim' : ''}`} aria-label={tx('ok.kalanSure')}>
        <i style={{ width: `${Math.min(100, ((deadline - tick) / 60_000) * 100)}%` }} /><small>{view.turn === view.seat ? tx('ok.seninSuren') : tx('ok.dusunuyor', { who: names[view.turn] })} · {tx('ok.sn', { n: Math.ceil((deadline - tick) / 1000) })}</small>
      </div>}

      <main>
        {rakip(rel(2), "ust")}
        {rakip(rel(3), "sol")}
        {rakip(rel(1), "sag")}
        {atik(rel(2), "k-ust-sol")}
        {atik(rel(1), "k-ust-sag")}
        {atik(rel(3), "k-alt-sol")}
        {atik(view.seat, "k-alt-sag")}
        <div className="orta">
          {is101 && <div className="perler">
            {view.melds.length + view.pairs.length === 0 && <p>{tx('ok.masaKural', { fold: r?.folding ? tx('ok.katlamali') : tx('ok.katlamasiz'), help: assisted ? tx('ok.yardimli') : tx('ok.yardimsiz'), p: needPoints, c: needPairs })}</p>}
            {view.melds.length + view.pairs.length > 0 && r?.folding && <p className="baraj">{tx('ok.baraj', { p: needPoints, c: needPairs, last: r.bestSeat != null ? tx('ok.sonAcan', { who: names[r.bestSeat], n: r.best ?? 0 }) : '' })}</p>}
            {view.melds.map((m) => (
              <div className="per" key={`${m.seat}-${m.index}`} data-drop={`meld:${m.seat}:${m.index}`}
                onClick={() => { if (selected && myTurn) send({ type: 'lay', tileId: selected, target: m.seat, meld: m.index }) }}>
                {m.tiles.map((t) => <Face key={t.id} tile={t} okey={view.okey} small />)}
              </div>
            ))}
            {view.pairs.map((p, i) => <div className="per cift" key={i}>{p.tiles.map((t) => <Face key={t.id} tile={t} okey={view.okey} small />)}</div>)}
          </div>}
          <div className="yigin">
            <button className={`cek${myTurn && !view.hasDrawn ? ' hedef' : ''}`} disabled={!myTurn || view.hasDrawn} {...pileHandlers('wall', myTurn && !view.hasDrawn)}><span className="kapali">{view.wall}</span><small>{tx('ok.cekEtiket')}</small></button>
            <div><Face tile={view.indicator} okey={view.okey} /><small>{tx('ok.gosterge')}</small></div>
            {view.finishTile && <div className="biten"><Face tile={view.finishTile} okey={view.okey} /><small>{tx('ok.bitenTas')}</small></div>}
          </div>
        </div>
        {view.result && <div className="sonuc">
          <h3>{view.result.winner === null ? tx('ok.taslarBitti')
            : view.result.winner === view.seat ? tx('ok.kazandin')
              : r?.partners && view.result.winner === rel(2) ? tx('ok.esinBitirdi', { who: names[view.result.winner] })
                : tx('ok.kazandi', { who: names[view.result.winner] })}</h3>
          <ScoreTable names={names} hand={view.result.scores} totals={totals} partners={!!r?.partners} me={view.seat} />
          <button onClick={next}>{tx('ok.yeniEl')}</button>
        </div>}
        {scoresOpen && totals && !view.result && <div className="sonuc">
          <h3>{tx('ok.puanTablosu', { n: totals.hands })}</h3>
          <ScoreTable names={names} totals={totals} partners={!!r?.partners} me={view.seat} />
          <button onClick={() => setScoresOpen(false)}>{tx('ok.kapat')}</button>
        </div>}
      </main>

      <p className={`ipucu${error || status || warn ? ' hata' : ''}`} role="status">{warn && !error && !status ? tx('ok.islenebilir') : ''}{bubbles.get(view.seat) && <span className="balon benim">{bubbles.get(view.seat)}</span>}{status || error || hint}</p>

      <div className="araclar">
        <button onClick={() => arrange(false)}>{tx('ok.seriDiz')}</button>
        <button onClick={() => arrange(true)}>{tx('ok.ciftDiz')}</button>
        {is101 && !amOpen && <>
          <button className={`ana ${assisted ? (points >= needPoints ? 'yesil' : 'kirmizi') : ''}`} disabled={!myTurn || !view.hasDrawn || (assisted && points < needPoints) || openGroups.length === 0}
            onClick={() => send({ type: 'open', melds: openGroups.map((m) => m.map((t) => t.id)) })}>{assisted ? tx('ok.acSayac', { n: points, max: needPoints }) : tx('ok.ac')}</button>
          <button disabled={!myTurn || !view.hasDrawn || (assisted && pairs.length < needPairs)} onClick={() => send({ type: 'openPairs', pairs: (assisted ? pairs : groups.filter((g) => g.length === 2)).map((p) => p.map((t) => t.id)) })}>{assisted ? tx('ok.ciftAcSayac', { n: pairs.length, max: needPairs }) : tx('ok.ciftAc')}</button>
        </>}
        {is101 && amOpen && <label><input type="checkbox" checked={autoLay} onChange={(e) => setAutoLay(e.target.checked)} />{tx('ok.otomatik')}</label>}
        {is101 && amOpen && !autoLay && <button className="ana" disabled={!view.canLay} onClick={() => send({ type: 'autoLay' })}>{tx('ok.isle')}</button>}
        {view.mustUse && <button onClick={() => send({ type: 'returnDiscard' })}>{tx('ok.geriBirak')}</button>}
        {selected && myTurn && view.hasDrawn && <button className="ana" onClick={() => discard(selected)}>{tx('ok.tasiAt')}</button>}
      </div>

      <div className="istaka" style={{ ['--cols' as string]: cols }}>
        {slots.map((id, i) => {
          const tile = id ? byId.get(id) : undefined
          return (
            <div key={i} className="yuva" data-drop={`slot:${i}`} onClick={() => { if (!tile && selected) { moveTo(selected, i); setSelected(null) } }}>
              {tile && <div className={`tut${selected === id ? ' secili' : ''}${drag?.id === id ? ' suruklenen' : ''}${fresh === id ? ' yeni' : ''}${layable.has(id!) ? ' islenir' : ''}`}
                data-puan={meldBadge.get(id!)}
                onPointerDown={(e) => down(e, tile.id)} onPointerMove={move} onPointerUp={up}
                onPointerCancel={() => { press.current = null; setDrag(null) }}>
                <Face tile={tile} okey={view.okey} />
              </div>}
            </div>
          )
        })}
      </div>

      {drag && byId.get(drag.id) && <div className="hayalet" style={{ left: drag.x, top: drag.y }}><Face tile={byId.get(drag.id)!} okey={view.okey} /></div>}
      {pileDrag && <div className="hayalet" style={{ left: pileDrag.x, top: pileDrag.y }}>
        {pileDrag.pile === 'discard' && view.thrown[rel(3)] ? <Face tile={view.thrown[rel(3)]!} okey={view.okey} /> : <span className="kapali" />}
      </div>}

      {online && chatOpen && <aside className="sohbet">
        <div className="sohbet-bas"><b>{tx('ok.sohbet')}</b><button onClick={() => setChatOpen(false)}>✕</button></div>
        <ul>
          {chat.filter((line) => !hidden(line.seat)).map((line) => (
            <li key={`${line.at}-${line.seat}`} className={line.seat === view.seat ? 'ben' : ''}>
              {line.seat !== view.seat && <ChatModeration name={line.name} pid={pids[line.seat] ?? null} text={line.text} context={`${kind}:${online?.code ?? ''}`}
                onMute={() => setMuted([...muted, line.seat])} onBlocked={blocked.add} />}
              <span>{line.text}</span>
            </li>
          ))}
        </ul>
        <div className="hazir">{QUICK_LINES.map((q) => <button key={q} onClick={() => say(q)}>{q}</button>)}</div>
        <div className="hazir emoji">{QUICK_EMOJI.map((q) => <button key={q} onClick={() => say(q)} aria-label={tx('ok.gonderEtiket', { q })}>{q}</button>)}</div>
        <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) say(text); setText('') }}>
          <input value={text} onChange={(e) => setText(e.target.value)} maxLength={200} placeholder={tx('ok.mesaj')} />
          <button>{tx('ok.gonder')}</button>
        </form>
      </aside>}
    </div>
  )
}


/** El puanı ve toplam (düşük olan iyidir). Eşli 101'de takım toplamları da gösterilir. */
function ScoreTable({ names, hand, totals, partners, me }: { names: string[]; hand?: number[]; totals: { hands: number; scores: number[] } | null; partners: boolean; me: number }) {
  const total = totals?.scores ?? [0, 0, 0, 0]
  const rows = [0, 1, 2, 3]
  const teams = partners ? [[0, 2], [1, 3]] : []
  const teamHand = hand ? teamScores(hand) : null
  const teamTotal = teamScores(total)
  return (
    <table className="puan-tablo">
      <thead><tr><th>{tx('ok.oyuncu')}</th>{hand && <th>{tx('ok.buEl')}</th>}<th>{tx('ok.toplam')}{totals ? ` (${totals.hands})` : ''}</th></tr></thead>
      <tbody>
        {rows.map((seat) => <tr key={seat} className={seat === me ? 'ben' : ''}><td>{names[seat]}</td>{hand && <td>{hand[seat]}</td>}<td>{total[seat]}</td></tr>)}
        {teams.map((team, t) => <tr key={`t${t}`} className="takim"><td>{team.includes(me) ? tx('ok.seninTakim') : tx('ok.rakipTakim')}</td>{teamHand && <td>{teamHand[t]}</td>}<td>{teamTotal[t]}</td></tr>)}
      </tbody>
    </table>
  )
}
