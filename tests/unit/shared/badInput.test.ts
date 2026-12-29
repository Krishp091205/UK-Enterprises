import { describe, expect, it } from 'vitest'
import { parseFilters } from '../../../src/lib/stones/stones'
import { pageNumber } from '../../../src/components/ui/Pager'
import { message } from '../../../src/lib/accounts/messages'
import { isUuid } from '../../../src/lib/shared/format'

// Links people edit by hand, or bots send: none of these may crash a page or reach the database as junk.
describe('bad input in links', () => {
  it('catalogue filters drop junk values', () => {
    const f = parseFilters(new URLSearchParams('category=<script>&nature=x&clarity=%00&minCarat=-1&maxCarat=1e999&minPrice=abc&maxPrice=NaN&sort=drop'))
    expect(f).toEqual({ sort: 'newest' })
  })
  it('new catalogue filters drop junk values', () => {
    const f = parseFilters(new URLSearchParams('q=%25%2A%28%29&lab=<script>&seller=admin&certified=yes&available=%00'))
    expect(f).toEqual({ sort: 'newest' })
  })
  it('catalogue filters keep good values, including 0', () => {
    const f = parseFilters(new URLSearchParams('minCarat=0&maxPrice=0'))
    expect(f.minCarat).toBe(0)
    expect(f.maxPrice).toBe(0)
  })
  it('page numbers stay between 1 and 1000 for any value', () => {
    for (const [raw, want] of [[undefined, 1], ['', 1], ['abc', 1], ['-5', 1], ['0', 1], ['2.9', 2], ['1e999', 1000], [['2', '3'], 1], [['4'], 4], ['99999', 1000]] as const)
      expect(pageNumber(raw)).toBe(want)
  })
  it('unknown or repeated message keys show no message', () => {
    for (const k of [undefined, '', 'toString', '__proto__', 'constructor', ['bad_login', 'x'], 'nope']) expect(message(k)).toBeUndefined()
  })
  it('ids from links: wrong shapes are refused', () => {
    for (const bad of ['%20', ' 00000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-000000000000\n']) expect(isUuid(bad)).toBe(false)
  })
})
