import { describe, expect, it } from 'vitest'
import { publicTop, TOP_KEEP, updateTop, type TopRow } from './leaderboard'

const row = (i: number, chips: number): TopRow => ({ token: `t${i}`, name: `O${i}`, chips })

describe('çip sıralaması önbelleği', () => {
  it('yeni oyuncuyu doğru sıraya koyar', () => {
    const top = updateTop(updateTop(updateTop([], row(1, 500)), row(2, 900)), row(3, 700))
    expect(top.map((r) => r.token)).toEqual(['t2', 't3', 't1'])
  })
  it('aynı oyuncunun değeri güncellenir, ikinci satır açılmaz', () => {
    const top = updateTop(updateTop([row(1, 500), row(2, 400)], row(2, 800)), row(1, 100))
    expect(top).toEqual([row(2, 800), row(1, 100)])
  })
  it('en fazla TOP_KEEP satır tutar ve sondakinden düşük oyuncuyu almaz', () => {
    let top: TopRow[] = []
    for (let i = 0; i < TOP_KEEP + 10; i += 1) top = updateTop(top, row(i, 1000 + i))
    expect(top).toHaveLength(TOP_KEEP)
    expect(updateTop(top, row(999, 5)).some((r) => r.token === 't999')).toBe(false)
  })
  it('dışarıya anahtarı göstermez ve ilk 10 satırı verir', () => {
    let top: TopRow[] = []
    for (let i = 0; i < 20; i += 1) top = updateTop(top, row(i, i))
    const shown = publicTop(top)
    expect(shown).toHaveLength(10)
    expect(shown[0]).toEqual({ name: 'O19', chips: 19 })
    expect(JSON.stringify(shown)).not.toContain('t19')
  })
})
