// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import Chat from './Chat'

;(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const RIVAL_PID = 'p_0123456789abcdef0123'

function serve(blocked: string[]) {
  const calls: string[] = []
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo, init?: RequestInit) => {
    const url = String(input)
    calls.push(`${init?.method ?? 'GET'} ${url}`)
    const json = (data: unknown) => new Response(JSON.stringify(data), { status: 200, headers: { 'Content-Type': 'application/json' } })
    if (url.includes('/api/platform/misafir') || url.includes('/api/platform/ben')) return json({ id: 'p_me', name: 'Ben', avatar: '', signedIn: false, since: 0, games: [], badges: [], recent: [], tokens: { okey: null, tavla: null } })
    if (url.includes('/api/platform/tavla-oyuncu')) return json({ id: RIVAL_PID })
    if (url.includes('/api/platform/arkadaslar')) return json({ friends: [], invite: 'ABCDEFGH', blocked: blocked.map((id) => ({ id, name: 'Mert' })) })
    if (url.includes('/api/platform/engelle')) return json({ ok: true })
    return json({})
  }))
  return calls
}

async function renderChat() {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  await act(async () => {
    root.render(<Chat messages={[{ id: 1, seat: 'black', text: 'merhaba', at: 0 }]} you="white" rival="Mert" connected onSay={() => undefined} rivalId="abcdefgh23" code="TVKH22" />)
  })
  await act(async () => { host.querySelector<HTMLButtonElement>('button')!.click() })
  await act(async () => { await new Promise((r) => setTimeout(r, 20)) })
  return host
}

afterEach(() => { vi.unstubAllGlobals(); document.body.innerHTML = ''; localStorage.clear() })

describe('Tavla sohbetinde engelleme ve şikâyet', () => {
  it('rakibin adına dokununca sessize al, arkadaş ekle, engelle ve şikâyet seçenekleri çıkar', async () => {
    const calls = serve([])
    const host = await renderChat()
    expect(calls.some((c) => c.includes('/api/platform/tavla-oyuncu?id=abcdefgh23'))).toBe(true)
    const name = [...host.querySelectorAll('button')].find((b) => b.textContent === 'Mert ▾')!
    await act(async () => { name.click() })
    const items = [...host.querySelectorAll('[role=menuitem]')].map((b) => b.textContent)
    expect(items.join(' ')).toMatch(/Sessize al.*Arkadaş ekle.*Engelle.*Şikâyet et/)
  })

  it('engellenen rakibin mesajları gizlenir', async () => {
    serve([RIVAL_PID])
    const host = await renderChat()
    expect(host.textContent).not.toContain('merhaba')
    expect(host.textContent).toContain('engelledin')
  })
})
