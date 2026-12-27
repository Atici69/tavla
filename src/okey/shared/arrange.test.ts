import { describe, expect, it } from 'vitest'
import { placeAt } from './arrange'

describe('ıstakaya yerleştirme', () => {
  it('boş yuvaya taşır', () => {
    expect(placeAt(['a', null, 'b', null], 'b', 1)).toEqual(['a', 'b', null, null])
  })
  it('dolu yuvaya bırakınca taşları boşluğa kaydırır', () => {
    expect(placeAt(['a', 'b', 'c', null, 'n'], 'n', 0)).toEqual(['n', 'a', 'b', 'c', null])
  })
  it('geçersiz yuvada değişmez', () => {
    const s = ['a', null]
    expect(placeAt(s, 'a', 5)).toBe(s)
    expect(placeAt(s, 'x', 1)).toBe(s)
  })
})
