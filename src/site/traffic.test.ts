import { describe, expect, it } from 'vitest'
import { sourceOf, sourceOfReferrer } from './traffic'

const HOST = 'ultraentegre.site'
const NOW = 1_800_000_000_000

describe('ziyaret kaynağı', () => {
  it('reklam bağlantısındaki utm bilgisi önce gelir', () => {
    expect(sourceOf('?utm_source=meta&utm_campaign=aralik', 'https://www.google.com/', HOST, null, NOW)).toEqual({ source: 'meta', campaign: 'aralik', at: NOW })
  })

  it('Google ve Facebook reklam tıklaması ek olmadan tanınır', () => {
    expect(sourceOf('?gclid=abc', '', HOST, null, NOW).source).toBe('google-ads')
    expect(sourceOf('?fbclid=abc', '', HOST, null, NOW).source).toBe('facebook')
  })

  it('gelinen siteden kaynak adı çıkar, kendi sitemiz sayılmaz', () => {
    expect(sourceOfReferrer('https://l.instagram.com/?u=x', HOST)).toBe('instagram')
    expect(sourceOfReferrer('https://www.google.com.tr/', HOST)).toBe('google')
    expect(sourceOfReferrer('https://ultraentegre.site/okey/', HOST)).toBeNull()
    expect(sourceOfReferrer('https://ornek-forum.com/konu/1', HOST)).toBe('ornek-forum.com')
  })

  it('site içi gezintide önceki kaynak 30 gün hatırlanır, sonra doğrudan sayılır', () => {
    const saved = { source: 'meta', campaign: 'aralik', at: NOW - 86_400_000 }
    expect(sourceOf('', 'https://ultraentegre.site/', HOST, saved, NOW)).toBe(saved)
    expect(sourceOf('', '', HOST, { ...saved, at: NOW - 31 * 86_400_000 }, NOW).source).toBe('dogrudan')
  })
})
