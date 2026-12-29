import { describe, expect, it } from 'vitest'
import nextConfig from '../../../next.config'

const rules = await nextConfig.headers!()
const all = Object.fromEntries(rules.find((r) => r.source === '/:path*')!.headers.map((h) => [h.key, h.value]))

describe('security headers', () => {
  it('every page refuses framing, sniffing and plain http', () => {
    expect(all['X-Frame-Options']).toBe('DENY')
    expect(all['X-Content-Type-Options']).toBe('nosniff')
    expect(all['Strict-Transport-Security']).toMatch(/max-age=31536000/)
    expect(all['Strict-Transport-Security']).not.toMatch(/preload/)
    expect(all['Cross-Origin-Opener-Policy']).toBe('same-origin')
  })
  it('scripts load only from this site, with no eval outside development', () => {
    const csp = all['Content-Security-Policy']
    expect(csp).toMatch(/script-src 'self' 'unsafe-inline'(;|$)/)
    expect(csp).toContain("frame-ancestors 'none'")
    expect(csp).toContain("object-src 'none'")
  })
  it('signed-in areas carry noindex', () => {
    const r = rules.find((x) => x.headers.some((h) => h.key === 'X-Robots-Tag'))!
    expect(r.source).toContain('admin|buyer|seller|pay|pending|set-password')
  })
})
