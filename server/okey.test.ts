import { describe, expect, it } from 'vitest'
import { OkeyProfiles } from './okey'
import { fakeState } from '../test/fake-storage'

const TOKEN = 'aaaaaaaa-bbbb-cccc-dddd-000000000001'
const call = (p: OkeyProfiles, path: string, body: object) =>
  p.fetch(new Request(`https://profiles${path}`, { method: 'POST', body: JSON.stringify(body) })).then((r) => r.json<{ chips: number; played: number; wins: number }>())

describe('çip defteri', () => {
  it('aynı işlem kimliğiyle gelen masa ücreti ikinci kez düşülmez', async () => {
    const { state } = fakeState()
    const profiles = new OkeyProfiles(state as unknown as DurableObjectState)
    const first = await call(profiles, '/internal/charge', { token: TOKEN, stake: 100, op: 'okey:OKAC22:1:0:charge' })
    const again = await call(profiles, '/internal/charge', { token: TOKEN, stake: 100, op: 'okey:OKAC22:1:0:charge' })
    expect(first.chips).toBe(4900)
    expect(again.chips).toBe(4900)
    expect(again.played).toBe(1)
  })

  it('aynı işlem kimliğiyle gelen el sonu ödemesi ikinci kez yazılmaz', async () => {
    const { state } = fakeState()
    const profiles = new OkeyProfiles(state as unknown as DurableObjectState)
    // İlk galibiyet günlük görevi de tamamlayabilir; önemli olan tekrar gelen isteğin hiçbir şey değiştirmemesi.
    const first = await call(profiles, '/internal/pay', { token: TOKEN, amount: 400, win: true, op: 'okey:OKAC22:1:0:pay' })
    const again = await call(profiles, '/internal/pay', { token: TOKEN, amount: 400, win: true, op: 'okey:OKAC22:1:0:pay' })
    expect(first.chips).toBeGreaterThanOrEqual(5400)
    expect(again.chips).toBe(first.chips)
    expect(again.wins).toBe(1)
  })

  it('farklı ellerin ödemeleri ayrı ayrı yazılır', async () => {
    const { state } = fakeState()
    const profiles = new OkeyProfiles(state as unknown as DurableObjectState)
    const first = await call(profiles, '/internal/pay', { token: TOKEN, amount: 400, op: 'okey:OKAC22:1:0:pay' })
    const second = await call(profiles, '/internal/pay', { token: TOKEN, amount: 400, op: 'okey:OKAC22:2:0:pay' })
    expect(second.chips - first.chips).toBe(400)
  })

  it('sıralama önbellekten gelir ve oyuncu anahtarını göstermez', async () => {
    const { state, data } = fakeState()
    const profiles = new OkeyProfiles(state as unknown as DurableObjectState)
    await call(profiles, '/internal/pay', { token: TOKEN, name: 'Yakup', amount: 1000, op: 'x' })
    await call(profiles, '/internal/charge', { token: 'aaaaaaaa-bbbb-cccc-dddd-000000000002', name: 'Deniz', stake: 100, op: 'y' })
    expect(data.has('top')).toBe(true)
    const rows = await profiles.fetch(new Request('https://profiles/api/leaderboard')).then((r) => r.json<{ name: string; chips: number }[]>())
    expect(rows).toEqual([{ name: 'Yakup', chips: 6000 }, { name: 'Deniz', chips: 4900 }])
    expect(JSON.stringify(rows)).not.toContain(TOKEN)
  })

  it('önbellek yokken eski profillerden bir kez kurulur', async () => {
    const { state, data } = fakeState()
    data.set('p:aaaaaaaa-bbbb-cccc-dddd-000000000009', { name: 'Eski', chips: 9000, wins: 0, played: 0, bonusDay: '' })
    const profiles = new OkeyProfiles(state as unknown as DurableObjectState)
    const rows = await profiles.fetch(new Request('https://profiles/api/leaderboard')).then((r) => r.json<{ name: string }[]>())
    expect(rows[0]).toEqual({ name: 'Eski', chips: 9000 })
  })

  it('günlük temizlik 7 günden eski işlem kimliklerini siler', async () => {
    const { state, data } = fakeState()
    data.set('op:eski', Date.now() - 8 * 86_400_000)
    data.set('op:yeni', Date.now())
    await new OkeyProfiles(state as unknown as DurableObjectState).alarm()
    expect(data.has('op:eski')).toBe(false)
    expect(data.has('op:yeni')).toBe(true)
  })

  it('dışarıdan gelen /api/ yolu işlem kimliği taşısa bile masa işlemi yapamaz', async () => {
    const { state } = fakeState()
    const profiles = new OkeyProfiles(state as unknown as DurableObjectState)
    const r = await call(profiles, '/api/pay', { token: TOKEN, amount: 99999, op: 'z' })
    expect(r.chips).toBe(5000)
  })
})
