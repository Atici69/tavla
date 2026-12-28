// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it } from 'vitest'
import { setLocale } from '../i18n'
import { MoreGames } from './Home'

;(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true

async function render() {
  const host = document.createElement('div')
  document.body.appendChild(host)
  await act(async () => { createRoot(host).render(<MoreGames />) })
  return host
}

afterEach(() => { setLocale('tr'); document.body.innerHTML = '' })

describe('Ana sayfada diğer oyunlar şeridi', () => {
  it('dokuz oyunu ilk üç oyunla aynı kartlarla ve doğru bağlantılarla gösterir', async () => {
    const host = await render()
    const cards = [...host.querySelectorAll<HTMLAnchorElement>('.game-track a.game')]
    expect(cards).toHaveLength(9)
    expect(cards.map((a) => a.getAttribute('href'))).toContain('/oyunlar/?oyun=emlak')
    expect(cards.map((a) => a.getAttribute('href'))).toContain('/oyunlar/?bulmaca=sudoku')
    expect(host.textContent).toContain('Emlak Ustası')
    expect(host.querySelectorAll('.track-arrow')).toHaveLength(2)
  })

  it('İngilizcede oyun adları çevrilir', async () => {
    setLocale('en')
    const host = await render()
    expect(host.textContent).toContain('Play now ›')
    expect(host.textContent).toContain('Board game')
  })
})
