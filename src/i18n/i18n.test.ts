import { describe, expect, it } from 'vitest'
import { detectLocale, formatNumber, isRtl, setLocale, t } from './index'
import { tr, type MessageKey } from './tr'
import { en } from './en'
import { ar } from './ar'

const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()

describe('dil altyapısı', () => {
  it('yer tutucuları doldurur', () => {
    setLocale('tr')
    expect(t('profil.oynanan', { n: 12 })).toBe('12 el')
  })
  it('İngilizce ve Arapça her anahtarı aynı yer tutucularla çevirir', () => {
    for (const dict of [en, ar]) {
      for (const key of Object.keys(tr) as MessageKey[]) {
        expect(dict[key], key).toBeTruthy()
        expect(placeholders(dict[key]), key).toEqual(placeholders(tr[key]))
      }
    }
  })
  it('Arapçada sayfa sağdan sola döner, rakamlar Batı rakamı kalır', () => {
    setLocale('ar')
    expect(isRtl()).toBe(true)
    expect(t('profil.baslik')).toBe('ملفي')
    expect(formatNumber(12500)).toMatch(/12.500/)
    setLocale('en')
    expect(isRtl()).toBe(false)
    expect(t('profil.seviye', { n: 3 })).toBe('Level 3')
  })
  it('saklanan seçim, sonra tarayıcı dili, sonra Türkçe', () => {
    expect(detectLocale('ar', ['en-US'])).toBe('ar')
    expect(detectLocale(null, ['de-DE', 'en-GB'])).toBe('en')
    expect(detectLocale('xx', ['fr'])).toBe('tr')
  })
  it('sayıları seçili dile göre biçimler', () => {
    setLocale('tr')
    expect(formatNumber(12500)).toBe('12.500')
  })
})
