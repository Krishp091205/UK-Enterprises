import { describe, expect, it } from 'vitest'
import { commission, formatINR, isUuid } from '../../../src/lib/shared/format'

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

describe('isUuid', () => {
  it('accepts real ids and refuses junk from a link', () => {
    expect(isUuid('00000000-0000-0000-0000-000000000000')).toBe(true)
    expect(isUuid('3F2A9C1E-5B7D-4E8A-9C21-7D4E5F6A8B90')).toBe(true)
    for (const bad of ['abc', '', "'; --", 'x'.repeat(500), '../../admin', '\u0000', '3f2a9c1e-5b7d-4e8a-9c21-7d4e5f6a8b90x']) expect(isUuid(bad)).toBe(false)
  })
})
