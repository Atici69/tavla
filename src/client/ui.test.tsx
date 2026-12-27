// @vitest-environment jsdom
/**
 * Arayüz duman testleri: lobi, ayarlar, profil, bilgisayara karşı masa, online masa ve ders
 * gerçek bileşenlerle, sahte sunucuya karşı çizilir ve tıklanır. Görsel (piksel) karşılaştırma değildir.
 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { emptyRoom, join, viewFor, act as roomAct, type ClientMessage, type RoomData } from '../shared/room'

;(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const routes: Record<string, unknown> = {
  '/api/me': { account: null, providers: { google: false, facebook: false } },
  '/api/okey/profile': {
    name: 'Ayşe', chips: 5000, wins: 0, played: 0, bonusDay: '', bonusReady: true, bonusNext: 1000, wheelReady: true, prize: null,
    quests: [{ id: 'a', title: '3 el oyna', goal: 3, reward: 500, progress: 1, done: false }],
    xp: 0, level: 1, levelFrom: 0, levelTo: 50, newYear: { theme: false, giftOpen: false, claimed: false, chips: 0 }, award: 0,
  },
  '/api/okey/haftalik': { week: 'w', top: [{ name: 'Deniz', points: 12 }] },
  '/api/profile': {
    name: 'Ayşe', wins: 12, losses: 3, points: 20, rating: 1150, id: 'ab3cd4ef5g', gammons: 1, bestStreak: 4, modes: { quick: 10, friend: 5 },
    recent: [{ at: Date.now(), opponent: 'Mert', won: true, points: 2, kind: 'gammon', mode: 'quick' }],
  },
  '/api/leaderboard': [{ name: 'Deniz', wins: 9, losses: 1, points: 12, rating: 1210 }],
  '/api/tavla/canli': { players: 7, tables: 4, playing: 3, waiting: 1 },
  '/api/salonlar/tavla': [
    { salon: { id: 'tavla-kahve', game: 'tavla', name: 'Kahvehane', note: 'Klasik tavla', stake: 0, tables: [] }, tables: [{ game: 'tavla', code: 'TVKH22', players: ['Ali'], seats: 2, playing: false, at: 0 }], players: 1 },
  ],
  '/api/tavla/oyuncu': null,
}

/** Tek koltuklu sahte masa sunucusu: beyaz bu tarayıcı, siyah "Mert". */
class FakeSocket {
  static OPEN = 1; static CLOSED = 3; static CLOSING = 2; static CONNECTING = 0
  static last: FakeSocket | null = null
  readyState = 0
  sent: string[] = []
  onopen: (() => void) | null = null
  onmessage: ((e: { data: string }) => void) | null = null
  onclose: (() => void) | null = null
  room: RoomData = emptyRoom()
  constructor(public url: string) {
    FakeSocket.last = this
    setTimeout(() => { this.readyState = 1; this.onopen?.() }, 0)
  }
  push() { this.onmessage?.({ data: JSON.stringify({ type: 'state', room: viewFor(this.room, 'white', { white: true, black: true }) }) }) }
  send(raw: string) {
    this.sent.push(raw)
    if (raw === 'ping') return
    const message = JSON.parse(raw) as ClientMessage
    if (message.type === 'join') {
      // Açılış zarı 6-1: beyaz başlar.
      const dice = [0.9, 0.1]
      let i = 0
      this.room = join(join(emptyRoom(), message.token, message.name, () => dice[i++ % 2]).room, 'mert-anahtari-1234567', 'Mert', () => dice[i++ % 2]).room
      this.room = { ...this.room, seats: { ...this.room.seats, black: { ...this.room.seats.black!, id: 'mk7rt2pqaz' } } }
    } else this.room = roomAct(this.room, 'white', message, Math.random)
    this.push()
  }
  serverSays(message: object) { this.onmessage?.({ data: JSON.stringify(message) }) }
  drop() { this.readyState = 3; this.onclose?.() }
  close() { this.readyState = 3 }
}

let container: HTMLDivElement
let root: Root
const flush = async (ms = 0) => { await act(async () => { await new Promise((r) => setTimeout(r, ms)) }) }
const button = (text: string) => [...container.querySelectorAll('button')].find((b) => b.textContent?.includes(text)) as HTMLButtonElement | undefined
const click = async (el: Element | undefined | null) => { expect(el).toBeTruthy(); await act(async () => { (el as HTMLElement).click() }); await flush() }
const point = (n: number) => container.querySelector(`[aria-label^="Hane ${n}:"]`)

beforeEach(async () => {
  localStorage.clear()
  localStorage.setItem('tavla-name', 'Ayşe')
  history.replaceState(null, '', '/tavla/')
  vi.stubGlobal('fetch', async (input: string) => {
    const url = new URL(input, 'http://localhost')
    return new Response(JSON.stringify(routes[url.pathname] ?? null), { status: url.pathname in routes ? 200 : 404 })
  })
  vi.stubGlobal('WebSocket', FakeSocket)
  vi.stubGlobal('confirm', () => true)
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => { root.render(<App />) })
  await flush(10)
})
afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

describe('lobi', () => {
  it('ana eylem ilk bakışta, seçenekler, canlı sayılar, salonlar ve sıralama görünür', async () => {
    expect(button('Hemen oyna')?.className).toContain('hemen-oyna')
    for (const text of ['Arkadaşınla', 'Bilgisayara karşı', 'Salonlar']) expect(button(text)).toBeTruthy()
    expect(container.textContent).toContain('7 oyuncu masada')
    expect(container.textContent).toContain('Kahvehane')
    expect(button('Rakip ol')).toBeTruthy()
    expect(container.textContent).toContain('3 el oyna')
    await click(button('Tavla puanı'))
    expect(container.querySelector('table.lb')?.textContent).toContain('Deniz')
    expect(container.textContent).toContain('1150 puan')
  })

  it('ayarlar: tema ve animasyon kök sınıfına yansır, tarayıcıda saklanır', async () => {
    await click(container.querySelector('[aria-label="Ayarlar"]'))
    expect(container.querySelector('[role="dialog"][aria-label="Ayarlar"]')).toBeTruthy()
    await click(container.querySelector('[role="radio"][aria-checked="false"]'))
    await click(container.querySelector('[role="switch"][aria-label="Animasyonlar"]'))
    const app = container.querySelector('.tavla-app')!
    expect(app.className).toMatch(/tema-ceviz/)
    expect(app.className).toContain('hareketsiz')
    expect(JSON.parse(localStorage.getItem('tavla-ayar')!)).toMatchObject({ board: 'ceviz', motion: false })
  })

  it('profil: istatistik, oran, rozetler ve son maçlar', async () => {
    await click(button('Profilim'))
    expect(container.textContent).toContain('%80')
    expect(container.textContent).toContain('Rastgele rakip')
    expect(container.querySelectorAll('.rozet.kazanildi').length).toBeGreaterThanOrEqual(4)
    expect(container.querySelector('.mac-listesi')?.textContent).toContain('Mert')
  })
})

describe('bilgisayara karşı masa', () => {
  it('24 hane çizilir, zar atılınca oynanabilir pul ve hedef işaretlenir, hamle yapılır', async () => {
    await click(button('Bilgisayara karşı'))
    expect(container.querySelectorAll('.point')).toHaveLength(24)
    expect(container.textContent).toContain('167 pip')
    await click(button('Zar at'))
    expect(container.querySelectorAll('.die').length).toBeGreaterThanOrEqual(2)
    const movable = container.querySelector('.point.movable')
    await click(movable)
    const target = container.querySelector('.point.target')
    expect(target).toBeTruthy()
    const before = container.querySelectorAll('.die').length
    await click(target)
    // Bir zar kullanıldı (ya da tur bitip bilgisayara geçti)
    expect(container.querySelectorAll('.die').length === before - 1 || container.textContent!.includes('Bilgisayar oynuyor')).toBe(true)
  })
})

describe('online masa', () => {
  it('oyuncu şeritleri, süre halkası ve açılış zarı görünür; bağlantı kopunca uyarı çıkar', async () => {
    history.replaceState(null, '', '/tavla/?oda=ABCDEF')
    await click(button('Arkadaşınla'))
    await flush(5)
    expect(container.querySelector('.ust-oyuncu')?.textContent).toContain('Mert')
    expect(container.querySelector('.alt-oyuncu')?.textContent).toContain('Ayşe')
    expect(container.querySelector('[role="timer"]')).toBeTruthy()
    expect(container.textContent).toMatch(/Açılış zarı|Sıra sende/)
    expect(JSON.parse(FakeSocket.last!.sent[0])).toMatchObject({ type: 'join', name: 'Ayşe' })
    await act(async () => FakeSocket.last!.drop())
    expect(container.textContent).toContain('Bağlantı koptu, yeniden bağlanılıyor')
  })

  it('aynı masa başka pencerede açılınca açıklama ve "Bu pencerede devam et" çıkar', async () => {
    await click(button('Arkadaşınla'))
    await flush(5)
    await act(async () => FakeSocket.last!.serverSays({ type: 'error', message: 'Bu masa başka bir pencerede açıldı.', fatal: true, reason: 'replaced' }))
    expect(container.textContent).toContain('Bu masa başka bir pencerede açıldı.')
    const first = FakeSocket.last
    await click(button('Bu pencerede devam et'))
    await flush(5)
    expect(FakeSocket.last).not.toBe(first)
  })

  it('pes edince sonuç ekranı, maç skoru ve arkadaş ekleme çıkar', async () => {
    await click(button('Arkadaşınla'))
    await flush(5)
    await click(container.querySelector('[aria-label="Masa menüsü"]'))
    await click(button('Pes et'))
    expect(container.querySelector('.result')?.textContent).toContain('Bu el rakibin')
    expect(container.querySelector('.mac-skoru')).toBeTruthy()
    await click(button('arkadaş ekle'))
    expect(JSON.parse(localStorage.getItem('tavla-arkadaslar')!)[0]).toMatchObject({ id: 'mk7rt2pqaz', name: 'Mert' })
  })
})

describe('etkileşimli ders', () => {
  it('ilk adım tahtada iki tıklamayla kapı yapılarak geçilir', async () => {
    await click(button('Tavla öğren'))
    expect(container.textContent).toContain('1. Kapı yap')
    await click(point(8)); await click(point(5))
    await click(point(6)); await click(point(5))
    expect(container.textContent).toContain('Harika, doğru yaptın!')
    await click(button('Sonraki adım'))
    expect(container.textContent).toContain('2. Rakibi kır')
  })
})
