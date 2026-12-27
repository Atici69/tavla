// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import Monitor, { type MonitorData } from './Monitor'

;(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const AT = Date.parse('2026-12-27T19:00:00Z')
const DATA: MonitorData = {
  at: AT,
  online: { total: 5, byPlace: { okey: 3, tavla: 2 } },
  tables: [
    { game: 'okey', name: 'Okey', code: 'OKAC22', players: 1, seats: 4, bots: 3, playing: true, spectators: 0, salon: 'Acemi Salonu', at: AT - 30_000 },
    { game: 'tavla', name: 'Tavla', code: 'TVKH22', players: 1, seats: 2, bots: 0, playing: false, spectators: 0, salon: 'Kahvehane', at: AT - 120_000 },
  ],
  summary: { openTables: 2, playingTables: 1, realSeated: 2, botSeats: 3, spectators: 0, waiting: 1 },
  errors: [{ place: 'tarayıcı /okey/', message: 'x is undefined', n: 4, last: AT - 60_000 }],
  errorsToday: 4,
  complaints: { open: 1, latest: [] },
  today: { newPlayers: 7, activePlayers: 12, matches: 20, matchesByGame: { okey: 15, tavla: 5 } },
  traffic: [{ source: 'meta', campaign: 'aralik', ziyaret: 40, oyun: 10 }],
  days: [{ day: '2026-12-27', newPlayers: 7, activePlayers: 12, matches: 20, ziyaret: 40, oyun: 10 }],
  db: true,
}

afterEach(() => { vi.unstubAllGlobals(); document.body.innerHTML = '' })

describe('yönetim paneli canlı izleme', () => {
  it('sayıları, masaları, kaynakları ve hataları gösterir; parolayı başlıkta gönderir', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(DATA), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const root = document.createElement('div')
    document.body.appendChild(root)
    await act(async () => { createRoot(root).render(<Monitor adminKey="gizli-anahtar" />) })
    await act(async () => { await Promise.resolve() })
    const text = root.textContent ?? ''
    expect(text).toContain('Çevrimiçi oyuncu5')
    expect(text).toContain('Bilgisayar koltuğu3')
    expect(text).toContain('Acemi Salonu · OKAC22')
    expect(text).toContain('🤖 3')
    expect(text).toContain('%25')
    expect(text).toContain('x is undefined')
    expect(text).toContain('Okey: 3')
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/admin/canli')
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer gizli-anahtar')
  })

  it('parola yanlışsa bunu söyler', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('Yetkisiz', { status: 401 })))
    const root = document.createElement('div')
    document.body.appendChild(root)
    await act(async () => { createRoot(root).render(<Monitor adminKey="yanlis" />) })
    await act(async () => { await Promise.resolve() })
    expect(root.textContent).toContain('Parola yanlış')
  })
})
