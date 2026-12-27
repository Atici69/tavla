import { useCallback, useEffect, useRef, useState } from 'react'
import { addTotals, apply, botTurn, createMatch, PenaltyError, turnSeat, viewFor, type Action, type Kind, type Match, type TableRules, type Totals, type View } from '../shared/match'
import type { ChatLine, PlayInfo, ServerMessage } from '../shared/protocol'
import { playerName, playerToken } from './player'

export interface Online { code: string; stake: number; rules?: TableRules }
export interface TableDriver {
  view: View | null
  names: string[]
  /** Koltuklardaki gerçek oyuncuların platform kimlikleri (bot koltuğu null). */
  pids: (string | null)[]
  chat: ChatLine[]
  play: PlayInfo | null
  totals: Totals | null
  /** Sıradaki oyuncunun süresinin bittiği an (sunucu saati), yoksa 0. */
  deadline: number
  error: string
  status: string
  send: (action: Action) => void
  say: (text: string) => void
  next: () => void
}

export function useTable(kind: Kind, online: Online | null, rules: TableRules = {}): TableDriver {
  const [match, setMatch] = useState<Match | null>(() => (online ? null : createMatch(kind, rules)))
  const [remote, setRemote] = useState<{ view: View; names: string[]; pids?: (string | null)[]; chat: ChatLine[]; play?: PlayInfo | null; totals?: Totals | null; deadline?: number } | null>(null)
  const [error, setError] = useState('')
  const [status, setStatus] = useState(online ? 'Masaya bağlanılıyor…' : '')
  const socket = useRef<WebSocket | null>(null)
  // Bilgisayara karşı oyunda toplam puan tarayıcıda tutulur.
  const [localTotals, setLocalTotals] = useState<Totals | null>(null)
  const counted = useRef<Match | null>(null)
  useEffect(() => {
    if (online || !match?.game.finished || counted.current === match) return
    counted.current = match
    const result = viewFor(match, 0).result
    if (result) setLocalTotals((t) => addTotals(t ?? undefined, result.scores))
  }, [online, match])

  useEffect(() => {
    if (!online) return
    let closed = false
    let retry = 0
    const connect = async () => {
      const scheme = location.protocol === 'https:' ? 'wss' : 'ws'
      // Oturum varsa tek kullanımlık masa bileti alınır; yoksa (eski tarayıcı kaydı) anahtarla bağlanılır.
      const ticket = await fetch('/api/platform/bilet', { method: 'POST', credentials: 'same-origin' })
        .then((r) => (r.ok ? r.json() as Promise<{ bilet: string }> : null)).catch(() => null)
      if (closed) return
      const who: Record<string, string> = ticket?.bilet ? { bilet: ticket.bilet } : { token: playerToken() }
      const query = new URLSearchParams({ ...who, name: playerName(), stake: String(online.stake), kat: online.rules?.folding ? '1' : '0', yardim: online.rules?.assisted === false ? '0' : '1', esli: online.rules?.partners ? '1' : '0' })
      const ws = new WebSocket(`${scheme}://${location.host}/ws/${kind}/${online.code}?${query}`)
      socket.current = ws
      ws.onopen = () => setStatus('')
      ws.onmessage = (event) => {
        const message = JSON.parse(event.data) as ServerMessage
        if (message.t === 'state') { setRemote(message); setError('') }
        else if (message.t === 'error') setError(message.message)
        else { closed = true; setStatus(message.message) }
      }
      ws.onclose = (event) => {
        if (closed || event.reason === 'başka sekme') return
        setStatus('Bağlantı koptu, yeniden deneniyor…')
        retry = window.setTimeout(() => void connect(), 2000)
      }
    }
    void connect()
    return () => { closed = true; window.clearTimeout(retry); socket.current?.close() }
  }, [kind, online])

  // Bilgisayara karşı oyunda bot sırası.
  useEffect(() => {
    if (online || !match || match.game.finished || turnSeat(match) === 0) return
    const timer = window.setTimeout(() => setMatch(botTurn(match)), 700)
    return () => window.clearTimeout(timer)
  }, [online, match])

  const send = useCallback((action: Action) => {
    if (online) { socket.current?.send(JSON.stringify({ t: 'action', action })); return }
    try {
      setMatch(apply(match!, 0, action))
      setError('')
    } catch (problem) {
      if (problem instanceof PenaltyError) setMatch(problem.match)
      setError(problem instanceof Error ? problem.message : 'Hamle yapılamadı.')
    }
  }, [online, match])

  return {
    view: online ? remote?.view ?? null : match && viewFor(match, 0),
    names: remote?.names ?? ['Sen', 'Arda', 'Deniz', 'Emre'],
    pids: remote?.pids ?? [],
    chat: remote?.chat ?? [],
    play: remote?.play ?? null,
    totals: online ? remote?.totals ?? null : localTotals,
    deadline: online ? remote?.deadline ?? 0 : 0,
    error, status, send,
    say: (text) => socket.current?.send(JSON.stringify({ t: 'chat', text })),
    next: () => {
      if (online) socket.current?.send(JSON.stringify({ t: 'next' }))
      else { setMatch(createMatch(kind, rules)); setError('') }
    },
  }
}
