import { describe, expect, it } from 'vitest'
import { retryDelay } from './connection'

describe('yeniden bağlanma', () => {
  it('bekleme süresi artar ve 8 saniye civarında durur', () => {
    const mid = () => 0.5
    expect(retryDelay(0, mid)).toBe(500)
    expect(retryDelay(1, mid)).toBe(1000)
    expect(retryDelay(3, mid)).toBe(4000)
    expect(retryDelay(10, mid)).toBe(8000)
    expect(retryDelay(10, () => 1)).toBeLessThanOrEqual(9600)
    expect(retryDelay(0, () => 0)).toBeGreaterThanOrEqual(400)
  })
})
