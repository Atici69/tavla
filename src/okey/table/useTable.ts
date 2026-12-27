import { useCallback, useEffect, useRef, useState } from 'react'
import { apply, botTurn, createMatch, PenaltyError, turnSeat, viewFor, type Action, type Kind, type Match, type TableRules, type View } from '../shared/match'
import type { ChatLine, PlayInfo, ServerMessage } from '../shared/protocol'
import { playerName, playerToken } from './player'

export interface Online { code: string; stake: number; rules?: TableRules }
export interface TableDriver {
  view: View | null
  names: string[]
  chat: ChatLine[]
  play: PlayInfo | null
  error: string
  status: string
  send: (action: Action) => void
  say: (text: string) => void
  next: () => void
}

export function useTable(kind: Kind, online: Online | null, rules: TableRules = {}): TableDriver {
  const [match, setMatch] = useState<Match | null>(() => (online ? null : createMatch(kind, rules)))
  const [remote, setRemote] = useState<{ view: View; names: string[]; chat: ChatLine[]; play?: PlayInfo | null } | null>(null)
  const [error, setError] = useState('')
  const [status, setStatus] = useState(online ? 'Masaya bağlanılıyor…' : '')
  const socket = useRef<WebSocket | null>(null)

  useEffect(() => {
    if (!online) return
    let closed = false
    let retry = 0
    const connect = () => {
      const scheme = location.protocol === 'https:' ? 'wss' : 'ws'
      const query = new URLSearchParams({ token: playerToken(), name: playerName(), stake: String(online.stake), kat: online.rules?.folding ? '1' : '0', yardim: online.rules?.assisted === false ? '0' : '1' })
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
        retry = window.setTimeout(connect, 2000)
      }
    }
    connect()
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
    chat: remote?.chat ?? [],
    play: remote?.play ?? null,
    error, status, send,
    say: (text) => socket.current?.send(JSON.stringify({ t: 'chat', text })),
    next: () => {
      if (online) socket.current?.send(JSON.stringify({ t: 'next' }))
      else { setMatch(createMatch(kind, rules)); setError('') }
    },
  }
}
