import { describe, expect, it } from 'vitest'
import { CLARITY_GRADES, ownPaths, parseFilters, sellerLabel } from '@/lib/stones/stones'

const p = (s: string) => new URLSearchParams(s)

describe('sellerLabel', () => {
  it('labels private and open sellers', () => {
    expect(sellerLabel('private')).toBe('UK Enterprises Collection')
    expect(sellerLabel('open')).toBe('Verified seller')
  })
})

describe('parseFilters', () => {
  it('reads valid values', () => {
    expect(parseFilters(p('category=gem&nature=lab_grown&minCarat=1.5&maxCarat=3&clarity=VS1&minPrice=1000&maxPrice=50000&sort=price_asc'))).toEqual({
      category: 'gem', nature: 'lab_grown', minCarat: 1.5, maxCarat: 3, clarity: 'VS1',
      minPrice: 1000, maxPrice: 50000, sort: 'price_asc',
    })
  })
  it('defaults sort to newest and drops everything else when empty', () => {
    expect(parseFilters(p(''))).toEqual({ sort: 'newest' })
  })
  it('drops invalid values', () => {
    expect(parseFilters(p('clarity=ZZ&minCarat=abc&category=ruby&nature=x&minPrice=-5&maxPrice=&sort=cheapest'))).toEqual({ sort: 'newest' })
  })
  it('exposes clarity grades', () => {
    expect(CLARITY_GRADES).toHaveLength(11)
  })
})

describe('parseFilters caps', () => {
  it('drops absurdly large values', () => {
    expect(parseFilters(p('maxCarat=1001&maxPrice=1e13&minCarat=1000&minPrice=1000000000000'))).toEqual({
      sort: 'newest', minCarat: 1000, minPrice: 1e12,
    })
  })
})

describe('ownPaths', () => {
  it('keeps own-folder paths and rejects others and traversal', () => {
    expect(ownPaths(['u1/a.jpg', 'u2/b.jpg', 'u1/../u2/c.jpg', 'u1/..x'], 'u1')).toEqual(['u1/a.jpg'])
    expect(ownPaths(null, 'u1')).toEqual([])
  })
})
