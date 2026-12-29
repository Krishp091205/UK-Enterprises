import { describe, expect, it } from 'vitest'
import { parseFilters, range } from '@/lib/stones/stones'

const parse = (qs: string) => parseFilters(new URLSearchParams(qs))

describe('carat and price ranges typed the wrong way round', () => {
  it('swaps a carat range where "from" is above "up to"', () => {
    const f = parse('minCarat=5&maxCarat=1')
    expect([f.minCarat, f.maxCarat]).toEqual([1, 5])
  })
  it('swaps a price range where "from" is above "up to"', () => {
    const f = parse('minPrice=900000&maxPrice=1000')
    expect([f.minPrice, f.maxPrice]).toEqual([1000, 900000])
  })
  it('keeps a range already in order, and equal ends', () => {
    expect(range(1, 5)).toEqual([1, 5])
    expect(range(2, 2)).toEqual([2, 2])
  })
  it('leaves a one-sided range alone', () => {
    expect(range(5, undefined)).toEqual([5, undefined])
    expect(range(undefined, 1)).toEqual([undefined, 1])
    const f = parse('minCarat=5&maxCarat=abc')
    expect([f.minCarat, f.maxCarat]).toEqual([5, undefined])
  })
})
