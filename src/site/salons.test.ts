import { describe, expect, it } from 'vitest'
import { SALONS, cleanReport, quickPick, salonOfTable, salonView, salonsFor } from './salons'

describe('salonlar', () => {
  it('masa kodları iki oyunun biçimine de uyar ve tekildir', () => {
    const all = SALONS.flatMap((s) => s.tables.map((c) => `${s.game}:${c}`))
    expect(new Set(all).size).toBe(all.length)
    for (const s of SALONS) for (const c of s.tables) {
      expect(c).toMatch(/^[A-Z0-9]{6}$/)
      if (s.game === 'tavla') expect(c).toMatch(/^[A-Z2-9]{6}$/)
    }
  })
  it('her oyunun üç salonu var', () => {
    expect(salonsFor('okey')).toHaveLength(3)
    expect(salonsFor('101')).toHaveLength(3)
    expect(salonsFor('tavla')).toHaveLength(3)
  })
  it('masa bilgisini salona yerleştirir', () => {
    const salon = salonsFor('okey')[0]
    const view = salonView(salon, [{ game: 'okey', code: salon.tables[2], players: ['Ali', 'Ayşe'], seats: 4, playing: true, at: 1 }])
    expect(view.players).toBe(2)
    expect(view.tables[2].players).toEqual(['Ali', 'Ayşe'])
    expect(view.tables[0].players).toEqual([])
    expect(salonOfTable('okey', salon.tables[2])?.id).toBe(salon.id)
  })
  it('bozuk raporu reddeder, adları kısaltır', () => {
    expect(cleanReport({ game: 'satranç', code: 'ABCDEF' })).toBeNull()
    expect(cleanReport({ game: 'okey', code: 'abc' })).toBeNull()
    const r = cleanReport({ game: 'tavla', code: 'TVCY22', players: ['  Çok   uzun bir oyuncu adı burada  '], playing: 1 })
    expect(r?.players[0].length).toBeLessThanOrEqual(20)
    expect(r?.seats).toBe(2)
    expect(r?.playing).toBe(true)
  })
})

describe('hemen oyna', () => {
  const views = salonsFor('okey').map((s) => salonView(s, []))
  it('kimse yoksa en ucuz salonun ilk masası', () => {
    expect(quickPick(views, 5000)?.code).toBe(views[0].tables[0].code)
  })
  it('oyuncu bekleyen masayı tercih eder', () => {
    const code = views[1].tables[3].code
    const withPlayer = salonsFor('okey').map((s) => salonView(s, [{ game: 'okey', code, players: ['Ayşe'], seats: 4, playing: true, at: 1 }]))
    expect(quickPick(withPlayer, 5000)?.code).toBe(code)
  })
  it('çipi yetmeyen salona göndermez', () => {
    const code = views[2].tables[0].code
    const withPlayer = salonsFor('okey').map((s) => salonView(s, [{ game: 'okey', code, players: ['Ayşe'], seats: 4, playing: true, at: 1 }]))
    expect(quickPick(withPlayer, 600)?.salon.stake).toBe(100)
  })
})
