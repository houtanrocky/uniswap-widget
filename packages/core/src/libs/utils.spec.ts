import { describe, it, expect } from 'vitest'
import { fromReadableAmount, toReadableAmount } from './utils'

describe('libs/utils', () => {
  it('fromReadableAmount scales up by decimals', () => {
    expect(fromReadableAmount(1, 18).toString()).toBe('1000000000000000000')
  })

  it('preserves whole digits and fractional precision', () => {
    expect(toReadableAmount(1_000_000, 6)).toBe('1.0')
    expect(toReadableAmount(1_234_500, 6)).toBe('1.2345')
    expect(toReadableAmount('12345000000000000000001', 18)).toBe('12345.000000000000000001')
  })
})
