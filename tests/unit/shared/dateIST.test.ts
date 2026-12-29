import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { formatDateIST } from '../../../src/lib/shared/format'

describe('formatDateIST', () => {
  it('shows the Indian date, not the server date, just after midnight IST', () => {
    expect(formatDateIST('2026-12-24T19:30:00Z')).toBe('25 Dec 2026')
    expect(formatDateIST('2026-12-24T18:29:00Z')).toBe('24 Dec 2026')
  })
  it('shows nothing instead of crashing on a bad date', () => {
    expect(formatDateIST('')).toBe('')
    expect(formatDateIST('not a date')).toBe('')
  })
  it('admin pages use it instead of the server clock', () => {
    for (const f of ['src/app/admin/collectors/page.tsx', 'src/app/admin/enquiries/page.tsx']) {
      const src = readFileSync(f, 'utf8')
      expect(src).toContain('formatDateIST')
      expect(src).not.toContain('toLocaleDateString')
    }
  })
})
