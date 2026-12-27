import { describe, expect, it } from 'vitest'
import { seeded } from '../games/core/types'
import { countSolutions, daily, generate, isSolved, CLUES } from './sudoku'
import { score, validGuess, WORDS } from './words'

describe('sudoku', () => {
  it.each(['kolay', 'orta', 'zor'] as const)('%s bulmaca tek çözümlü ve çözümü doğru', (level) => {
    const { puzzle, solution } = generate(seeded(7), level)
    expect(countSolutions(puzzle)).toBe(1)
    expect(isSolved(puzzle, solution)).toBe(true)
    expect(puzzle.filter(Boolean).length).toBeGreaterThanOrEqual(CLUES[level])
    expect(puzzle.filter(Boolean).length).toBeLessThan(CLUES[level] + 12)
  })
  it('günün bulmacası aynı gün herkese aynı, ertesi gün farklı', () => {
    expect(daily('2026-12-27', 'orta').puzzle).toEqual(daily('2026-12-27', 'orta').puzzle)
    expect(daily('2026-12-28', 'orta').puzzle).not.toEqual(daily('2026-12-27', 'orta').puzzle)
  })
  it('ipucunu değiştiren ya da kuralı bozan çözüm kabul edilmez', () => {
    const { puzzle, solution } = generate(seeded(3), 'kolay')
    const broken = [...solution]; [broken[0], broken[1]] = [broken[1], broken[0]]
    expect(isSolved(puzzle, broken)).toBe(false)
    expect(isSolved(puzzle, solution.slice(0, 80))).toBe(false)
  })
})

describe('kelime', () => {
  it('listede yalnızca 5 harfli Türkçe kelimeler var', () => {
    expect(WORDS.length).toBeGreaterThan(250)
    for (const w of WORDS) expect([...w]).toHaveLength(5)
  })
  it('harf geri bildirimi tekrar eden harfleri doğru sayar', () => {
    expect(score('KALEM', 'KALEM')).toEqual([2, 2, 2, 2, 2])
    expect(score('ELMAS', 'KALEM')).toEqual([1, 1, 1, 1, 0])
    expect(score('KAKAO', 'KABAK')).toEqual([2, 2, 1, 2, 0])
    expect(score('kitap', 'KİTAP')).toEqual([2, 2, 2, 2, 2])
  })
  it('tahmin 5 Türkçe harf olmalı', () => {
    expect(validGuess('şeker')).toBe(true)
    expect(validGuess('abc')).toBe(false)
    expect(validGuess('ab1de')).toBe(false)
  })
})
