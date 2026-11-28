import { describe, expect, it } from 'vitest'
import {
  calculateCartTotals,
  compareDecimalAmounts,
  decimalToMinorUnits,
  formatMoney,
  minorUnitsToDecimal,
} from './money'

describe('marketplace money arithmetic', () => {
  it('converts decimal prices to integer kobo without floating-point rounding', () => {
    expect(decimalToMinorUnits('0.10')).toBe(BigInt(10))
    expect(decimalToMinorUnits('12.3')).toBe(BigInt(1230))
    expect(decimalToMinorUnits('9999999999.99')).toBe(BigInt('999999999999'))
    expect(minorUnitsToDecimal(BigInt(1230))).toBe('12.30')
  })

  it.each(['1.001', '1e3', '-1', '01.00', ''])('rejects unsupported decimal representation %s', (amount) => {
    expect(() => decimalToMinorUnits(amount)).toThrow()
  })

  it('formats exact minor units and compares decimal prices exactly', () => {
    expect(formatMoney(BigInt(123456), 'NGN')).toContain('1,234.56')
    expect(compareDecimalAmounts('0.10', '0.09')).toBeGreaterThan(0)
    expect(compareDecimalAmounts('25.00', '25')).toBe(0)
  })

  it('sums cart lines in minor units and rejects mixed currencies', () => {
    expect(calculateCartTotals([
      { currency: 'NGN', price: '0.10', quantity: 3 },
      { currency: 'NGN', price: '1.25', quantity: 2 },
    ])).toBe(BigInt(280))
    expect(() => calculateCartTotals([
      { currency: 'NGN', price: '10.00', quantity: 1 },
      { currency: 'USD', price: '10.00', quantity: 1 },
    ])).toThrow('A cart cannot contain more than one currency.')
  })

  it.each([0, -1, 1.5, 101])('rejects invalid aggregated cart quantity %s', (quantity) => {
    expect(() => calculateCartTotals([{ currency: 'NGN', price: '1.00', quantity }])).toThrow()
  })
})
