import { beforeEach, describe, expect, it, vi } from 'vitest'

// Added 19 Dec after the test-the-tests check: adding private columns to the catalogue card, or dropping the
// seller-folder check on certificates, went unnoticed before.
vi.mock('server-only', () => ({}))
let row: { seller_id: string; certificate_path: string | null; cert_number: string | null } | null
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: row, error: null }) }) }) }) }),
}))
const { CARD_COLUMNS, certificateOf } = await import('@/lib/stones/stoneData')

describe('catalogue card columns', () => {
  it('never ask for seller, check note, certificate file, report number or commission', () => {
    const cols = CARD_COLUMNS.split(',').map((c) => c.trim())
    for (const c of ['seller_id', 'check_note', 'certificate_path', 'cert_number', 'commission_inr', '*']) expect(cols).not.toContain(c)
  })
})

describe('certificateOf', () => {
  beforeEach(() => { row = null })
  it("gives the certificate only when it sits in the seller's own folder", async () => {
    row = { seller_id: 's1', certificate_path: 's1/c.pdf', cert_number: 'G1' }
    expect(await certificateOf('x')).toEqual({ path: 's1/c.pdf', number: 'G1' })
    for (const p of ['s2/c.pdf', 's1/../s2/c.pdf']) {
      row = { seller_id: 's1', certificate_path: p, cert_number: 'G1' }
      expect(await certificateOf('x')).toBeNull()
    }
  })
  it('gives nothing when there is no certificate', async () => {
    row = { seller_id: 's1', certificate_path: null, cert_number: null }
    expect(await certificateOf('x')).toBeNull()
  })
})
