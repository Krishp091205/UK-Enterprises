import { describe, expect, it } from 'vitest'
import { commission, formatINR } from '../src/lib/format'

describe('formatINR', () => {
  it('uses Indian grouping', () => {
    expect(formatINR(353600)).toBe('₹3,53,600')
    expect(formatINR(47500)).toBe('₹47,500')
  })
  it('shows Price on request for null', () => {
    expect(formatINR(null)).toBe('Price on request')
  })
})

describe('commission', () => {
  it('is 5% rounded to nearest rupee', () => {
    expect(commission(353600)).toBe(17680)
    expect(commission(999)).toBe(50)
  })
})
