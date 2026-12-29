import { describe, expect, it } from 'vitest'
import { formatINR } from '../../../src/lib/shared/format'

describe('formatINR with a missing or broken amount', () => {
  it('never shows NaN or Infinity', () => {
    expect(formatINR(undefined)).toBe('Price on request')
    expect(formatINR(Number.NaN)).toBe('Price on request')
    expect(formatINR(Number.POSITIVE_INFINITY)).toBe('Price on request')
  })
  it('still formats zero and real amounts', () => {
    expect(formatINR(0)).toBe('₹0')
    expect(formatINR(125000)).toBe('₹1,25,000')
  })
})
