import { describe, expect, it } from 'vitest'
import { formatNumber, setLocale, t } from './index'

describe('dil altyapısı', () => {
  it('yer tutucuları doldurur', () => {
    setLocale('tr')
    expect(t('profil.oynanan', { n: 12 })).toBe('12 el')
  })
  it('sözlüğü olmayan dilde Türkçeye düşer', () => {
    setLocale('ar')
    expect(t('profil.baslik')).toBe('Profilim')
  })
  it('sayıları seçili dile göre biçimler', () => {
    setLocale('tr')
    expect(formatNumber(12500)).toBe('12.500')
  })
})
