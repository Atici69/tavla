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

describe('ıstaka dizilişi', () => {
  const tile = (id: string) => ({ id } as never)
  it('perleri aralıklı koyar, kalan taşları perlere değdirmez', async () => {
    const { layout, rackGroups } = await import('./arrange')
    const melds = [['a', 'b', 'c'], ['d', 'e', 'f'], ['g', 'h', 'i']].map((g) => g.map(tile))
    const rest = Array.from({ length: 13 }, (_, i) => tile(`r${i}`))
    const slots = layout(melds, rest, 13)
    expect(slots.filter(Boolean)).toHaveLength(22)
    const groups = rackGroups(slots, [...melds.flat(), ...rest], 13).map((g) => g.map((t) => t.id).join(''))
    for (const m of ['abc', 'def', 'ghi']) expect(groups).toContain(m)
  })
})
