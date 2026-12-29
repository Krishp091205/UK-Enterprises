import { describe, expect, it } from 'vitest'
import { pageNumber } from '../../../src/components/ui/Pager'

describe('pageNumber', () => {
  it('reads a page from ?page=', () => expect(pageNumber('3')).toBe(3))
  it('falls back to 1 for missing or bad values', () => {
    for (const raw of [undefined, '', 'abc', '0', '-4', ['2', '3']]) expect(pageNumber(raw)).toBe(1)
  })
  it('drops fractions and caps at 1000', () => {
    expect(pageNumber('2.9')).toBe(2)
    expect(pageNumber('99999')).toBe(1000)
  })
})
