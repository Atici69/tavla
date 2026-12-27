import { describe, expect, it } from 'vitest'
import { cleanChat, QUICK_LINES, recentBySeat } from './chat'

describe('masa sohbeti', () => {
  it('hazır mesajlar bozulmadan geçer', () => {
    for (const line of QUICK_LINES) expect(cleanChat(line)).toBe(line)
  })
  it('kaba sözcükleri yıldızlar, ekli hâllerini de', () => {
    expect(cleanChat('sen salaksın')).toBe('sen ******')
    expect(cleanChat('AMK ya')).toBe('*** ya')
    expect(cleanChat('aptallar!')).toBe('******')
  })
  it('masum sözcüklere dokunmaz', () => {
    expect(cleanChat('malzeme yok, sıkıldım biraz')).toBe('malzeme yok, sıkıldım biraz')
    expect(cleanChat('götürdün eli')).toBe('götürdün eli')
  })
  it('boşlukları toplar ve uzunluğu keser', () => {
    expect(cleanChat('  selam    millet  ')).toBe('selam millet')
    expect(cleanChat('a'.repeat(300))).toHaveLength(200)
    expect(cleanChat('   ')).toBe('')
  })
  it('son 6 saniyedeki mesajı koltuğa göre verir', () => {
    const lines = [
      { seat: 1, text: 'eski', at: 1000 },
      { seat: 2, text: 'ilk', at: 9000 },
      { seat: 2, text: 'son', at: 9500 },
    ]
    const m = recentBySeat(lines, 10_000)
    expect(m.get(1)).toBeUndefined()
    expect(m.get(2)).toBe('son')
  })
})
