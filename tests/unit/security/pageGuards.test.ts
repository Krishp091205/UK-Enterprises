import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { canSeeCertificate, looksLikePdf } from '@/lib/stones/certificates'

// Added 21 Dec after the break-and-recheck: showing the certificate to signed-out visitors, showing pending or
// rejected stones on the stone page, and dropping the id check on the pay page all went unnoticed.
describe('certificate rules', () => {
  it('only approved accounts see a certificate', () => {
    expect(canSeeCertificate({ status: 'approved' })).toBe(true)
    for (const p of [null, undefined, { status: 'pending' }, { status: 'rejected' }]) expect(canSeeCertificate(p)).toBe(false)
    expect(canSeeCertificate({ status: 'approved', role: 'buyer' })).toBe(true)
    expect(canSeeCertificate({ status: 'approved', role: 'admin' })).toBe(true)
    expect(canSeeCertificate({ status: 'approved', role: 'seller' })).toBe(false)
  })
  it('a PDF is a file that starts with %PDF-', () => {
    const b = (s: string) => new TextEncoder().encode(s)
    expect(looksLikePdf(b('%PDF-1.7\n'))).toBe(true)
    for (const s of ['', '%PDF', '<html>', 'GIF89a', ' %PDF-1.7']) expect(looksLikePdf(b(s))).toBe(false)
  })
})

describe('page guards', () => {
  const stone = readFileSync('src/app/stone/[id]/page.tsx', 'utf8')
  const pay = readFileSync('src/app/pay/[orderId]/page.tsx', 'utf8')
  it('the stone page reads only verified or reserved stones', () => {
    expect(stone).toMatch(/from\('listed_stones'\)[\s\S]*?\.in\('status', \['verified', 'reserved'\]\)/)
  })
  it('the stone page asks canSeeCertificate before reading the certificate', () => {
    expect(stone).toMatch(/if \(canSeeCertificate\(profile\) && hasCert\)\s*\{\s*const cert = await certificateOf/)
  })
  it('the pay page checks the role and the id before reading the order', () => {
    const role = pay.indexOf("await requireRole('buyer')"), id = pay.indexOf('if (!isUuid(orderId)) notFound()'), read = pay.indexOf("from('buyer_orders')")
    expect(role).toBeGreaterThan(-1)
    expect(id).toBeGreaterThan(role)
    expect(read).toBeGreaterThan(id)
  })
})

// Added 29 Dec: the built site logged a prerender error on every catalogue visit, because the clock was read before the
// page was marked as per-visitor. Each page that releases expired holds must open its client (or check the role) first.
describe('pages that release expired reservations', () => {
  for (const f of ['catalogue/page.tsx', 'stone/[id]/page.tsx', 'buyer/page.tsx', 'admin/enquiries/page.tsx']) {
    it(`${f} opens the per-visitor client first`, () => {
      const src = readFileSync(`src/app/${f}`, 'utf8')
      const first = src.search(/await (createClient|requireRole)\(/)
      expect(first).toBeGreaterThan(-1)
      expect(src.indexOf('await releaseExpiredReservations(')).toBeGreaterThan(first)
    })
  }
})
