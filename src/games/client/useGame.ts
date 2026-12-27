import { useCallback, useEffect, useRef, useState } from 'react'
import { GAMES } from '../registry'
import type { GameId, Level } from '../core/types'
import { playerToken, playerName } from '../../okey/table/player'
import { joinPlatform } from '../../site/platform'

export interface ChatLine { seat: number; name: string; text: string; at: number }
export interface TableState {
  started: boolean
  seat: number | null
  players: number
  names: string[]
  pids: (string | null)[]
  online: boolean[]
  view: unknown
  chat: ChatLine[]
  deadline: number
  spectators: number
  /** Elin hamle sayıları ve süresi (oyun sonu özeti). */
  summary?: { moves: number[]; seconds: number }
  /** Turnuva maçıysa turnuvanın kimliği. */
  tournament?: string | null
}
export type Mode = { kind: 'yerel'; players: number; level: Level } | { kind: 'cevrimici'; code: string; players: number; level: Level; spectate: boolean }

const BOT_DELAY = 700

/**
 * Oyun masası sürücüsü. Yerel modda kurallar tarayıcıda çalışır (bilgisayara karşı),
 * çevrimiçi modda bütün hamleler sunucuda doğrulanır; istemci yalnızca görüntüler.
 */
export function useGame(id: GameId, mode: Mode) {
  const game = GAMES[id].module
  const [local, setLocal] = useState<unknown>(() => (mode.kind === 'yerel' ? game.create(mode.players, Math.random) : null))
  const [remote, setRemote] = useState<TableState | null>(null)
  const [error, setError] = useState('')
  const [status, setStatus] = useState(mode.kind === 'cevrimici' ? 'Masaya bağlanılıyor…' : '')
  const socket = useRef<WebSocket | null>(null)
  const [moves, setMoves] = useState<number[]>([])
  const [began, setBegan] = useState(() => Date.now())
  const [ended, setEnded] = useState(0)
  const bump = (seat: number) => setMoves((m) => { const next = [...m]; next[seat] = (next[seat] ?? 0) + 1; return next })

  useEffect(() => {
    if (mode.kind !== 'cevrimici') return
    let closed = false
    let retry = 0
    let delay = 1000
    const connect = async () => {
      await joinPlatform()
      const ticket = mode.spectate ? null : await fetch('/api/platform/bilet', { method: 'POST', credentials: 'same-origin' })
        .then((r) => (r.ok ? r.json() as Promise<{ bilet: string }> : null)).catch(() => null)
      if (closed) return
      const who: Record<string, string> = mode.spectate ? { izle: '1' } : ticket?.bilet ? { bilet: ticket.bilet } : { token: playerToken() }
      const query = new URLSearchParams({ ...who, name: playerName() || 'Oyuncu', oyuncu: String(mode.players), seviye: mode.level })
      const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws/oyun/${id}/${mode.code}?${query}`)
      socket.current = ws
      ws.onopen = () => { setStatus(''); delay = 1000 }
      ws.onmessage = (event) => {
        const message = JSON.parse(event.data) as { t: string; message?: string } & TableState
        if (message.t === 'state') { setRemote(message); setError('') }
        else if (message.t === 'error') setError(message.message ?? 'Hata')
        else if (message.t === 'fatal') { closed = true; setStatus(message.message ?? 'Masaya girilemedi.') }
      }
      ws.onclose = (event) => {
        if (closed || event.reason === 'başka sekme') { if (event.reason === 'başka sekme') setStatus('Bu masa başka bir sekmede açıldı.'); return }
        setStatus('Bağlantı koptu, yeniden bağlanılıyor…')
        retry = window.setTimeout(() => void connect(), delay)
        delay = Math.min(delay * 2, 15_000)
      }
    }
    void connect()
    return () => { closed = true; window.clearTimeout(retry); socket.current?.close() }
  }, [id, mode])

  // Yerel oyunda bilgisayarın sırası.
  useEffect(() => {
    if (mode.kind !== 'yerel' || !local) return
    const seat = game.turn(local)
    if (seat <= 0) return
    const timer = window.setTimeout(() => {
      try { setLocal(game.apply(local, seat, game.bot(local, seat, mode.level, Math.random), Math.random)); bump(seat) } catch (e) { console.error(e) }
    }, BOT_DELAY)
    return () => window.clearTimeout(timer)
  }, [local, mode, game])

  const act = useCallback((action: unknown) => {
    if (mode.kind === 'cevrimici') { socket.current?.send(JSON.stringify({ t: 'action', action })); return }
    try { setLocal(game.apply(local, 0, game.parse(action), Math.random)); bump(0); setError('') } catch (e) { setError(e instanceof Error ? e.message : 'Hamle yapılamadı.') }
  }, [mode, game, local])

  const send = (message: object) => socket.current?.send(JSON.stringify(message))
  const localResult = mode.kind === 'yerel' && local ? game.result(local) : null
  useEffect(() => { if (localResult && !ended) setEnded(Date.now()) }, [localResult, ended])

  const table: TableState | null = mode.kind === 'yerel'
    ? {
        started: true, seat: 0, players: mode.players,
        names: ['Sen', ...Array.from({ length: mode.players - 1 }, (_, i) => `Bilgisayar ${i + 1}`)],
        pids: [], online: [], view: local ? game.view(local, 0) : null, chat: [], deadline: 0, spectators: 0,
        summary: { moves, seconds: Math.round(((ended || Date.now()) - began) / 1000) },
      }
    : remote

  return {
    table, error, status, act,
    turn: mode.kind === 'yerel' ? (local ? game.turn(local) : -1) : remote?.view ? turnOf(remote.view) : -1,
    result: mode.kind === 'yerel' ? localResult : resultOf(remote?.view),
    say: (text: string) => send({ t: 'chat', text }),
    start: () => send({ t: 'start' }),
    rematch: () => {
      if (mode.kind !== 'yerel') { send({ t: 'rematch' }); return }
      setLocal(game.create(mode.players, Math.random)); setMoves([]); setBegan(Date.now()); setEnded(0)
    },
  }
}

/** Görünümlerin ortak alanları: sıradaki koltuk ve sonuç. */
function turnOf(view: unknown): number {
  const v = view as { turn?: number; result?: unknown }
  return v.result ? -1 : v.turn ?? -1
}
function resultOf(view: unknown): { winners: number[]; scores: number[]; reason: string } | null {
  return ((view as { result?: { winners: number[]; scores: number[]; reason: string } } | null)?.result) ?? null
}
