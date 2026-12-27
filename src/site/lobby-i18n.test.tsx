// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '../i18n'
import { SALONS } from './salons'
import { salonName, salonNote } from './salonText'
import WeeklyBoard from './WeeklyBoard'

;(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true

afterEach(() => { setLocale('tr'); vi.unstubAllGlobals(); document.body.innerHTML = '' })

describe('Lobi ekranları seçili dilde', () => {
  it('her salonun adı ve notu üç dilde var, Türkçesi sunucudakiyle aynı', () => {
    for (const salon of SALONS) {
      expect(salonName(salon)).toBe(salon.name)
      expect(salonNote(salon)).toBe(salon.note)
    }
    setLocale('en')
    expect(salonName(SALONS[0])).toBe('Beginners’ Room')
    setLocale('ar')
    for (const salon of SALONS) expect(salonName(salon)).not.toBe(salon.name)
  })

  it('haftalık sıralama İngilizce çıkar', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ week: '2026-52', top: [] }), { status: 200 })))
    setLocale('en')
    const host = document.createElement('div')
    document.body.appendChild(host)
    await act(async () => { createRoot(host).render(<WeeklyBoard />) })
    await act(async () => { await new Promise((r) => setTimeout(r, 10)) })
    expect(host.textContent).toContain('Top players this week')
    expect(host.textContent).toContain('Nobody has scored this week yet')
  })
})
