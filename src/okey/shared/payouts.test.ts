import { describe, expect, it } from 'vitest'
import { opId, payouts } from './payouts'

describe('el sonu ödemeleri', () => {
  it('tek oyunda kazanan potun tamamını (4 ücret) alır', () => {
    expect(payouts(2, [true, true, true, true], 100, false)).toEqual([{ seat: 2, amount: 400, win: true }])
  })
  it('berabere elde ücret ödeyen herkes ücretini geri alır', () => {
    expect(payouts(null, [true, false, true, true], 500, false)).toEqual([
      { seat: 0, amount: 500, win: false }, { seat: 2, amount: 500, win: false }, { seat: 3, amount: 500, win: false },
    ])
  })
  it('eşli 101de bitiren ve karşısındaki eşi ikişer ücret alır', () => {
    expect(payouts(1, [true, true, true, true], 100, true)).toEqual([
      { seat: 1, amount: 200, win: true }, { seat: 3, amount: 200, win: true },
    ])
  })
  it('ücret ödemeden bot koltuğunu devralan kazansa da çip almaz', () => {
    expect(payouts(3, [true, true, true, false], 100, false)).toEqual([])
  })
  it('işlem kimliği masa, el, koltuk ve türe göre tekildir', () => {
    expect(opId('okey:OKAC22', 4, 1, 'pay')).toBe('okey:OKAC22:4:1:pay')
    expect(opId('okey:OKAC22', 4, 1, 'pay')).not.toBe(opId('okey:OKAC22', 5, 1, 'pay'))
  })
})
