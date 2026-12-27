// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it } from 'vitest'
import { setLocale } from '../i18n'
import Chat from './Chat'

;(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true

async function chatText() {
  const host = document.createElement('div')
  document.body.appendChild(host)
  await act(async () => {
    createRoot(host).render(<Chat messages={[]} you="white" rival="Mert" connected onSay={() => undefined} />)
  })
  await act(async () => { host.querySelector<HTMLButtonElement>('button')!.click() })
  return host
}

afterEach(() => { setLocale('tr'); document.body.innerHTML = '' })

describe('Tavla masası seçili dilde', () => {
  it('İngilizce ve Arapçada sohbet düğmeleri çevrilir', async () => {
    setLocale('en')
    let host = await chatText()
    expect(host.textContent).toContain('Mute opponent')
    expect(host.querySelector('input')!.placeholder).toBe('Write a message…')
    document.body.innerHTML = ''
    setLocale('ar')
    host = await chatText()
    expect(host.textContent).toContain('اكتم المنافس')
  })

  it('Türkçe varsayılan metinler değişmedi', async () => {
    const host = await chatText()
    expect(host.textContent).toContain('Rakibi sessize al')
    expect(host.textContent).toContain('Gönder')
  })
})
