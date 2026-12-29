import { beforeEach, describe, expect, it, vi } from 'vitest'

let result: { data: unknown; error: { message: string } | null }
vi.mock('next/cache', () => ({ revalidatePath: () => {} }))
vi.mock('@/lib/accounts/auth', () => ({ requireRole: async () => ({}) }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ rpc: async () => result }) }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => { throw new Error('not used by the demo checkout') } }))
const { payDemo } = await import('@/app/pay/[orderId]/actions')

const OID = '11111111-1111-4111-8111-111111111111'

describe('payDemo messages', () => {
  beforeEach(() => { result = { data: null, error: null } })
  it('returns the reference when paid', async () => {
    result = { data: 'DEMO-1', error: null }
    expect(await payDemo(OID, 'upi')).toEqual({ ref: 'DEMO-1' })
  })
  it('says the order cannot be paid when the database refuses it', async () => {
    result = { data: null, error: { message: 'order not payable' } }
    expect(await payDemo(OID, 'upi')).toEqual({ error: expect.stringContaining('can no longer be paid') })
  })
  it('says try again, not "can no longer be paid", on a fault', async () => {
    for (const message of ['permission denied for function pay_demo', 'fetch failed']) {
      result = { data: null, error: { message } }
      expect(await payDemo(OID, 'upi')).toEqual({ error: expect.stringContaining('Try again') })
    }
  })
  it('refuses a malformed order id or method without calling the database', async () => {
    result = { data: 'DEMO-1', error: null }
    for (const [id, method] of [['o', 'upi'], ['../x', 'upi'], [OID, 'cash'], [OID, '']] as const) {
      expect(await payDemo(id, method as 'upi')).toEqual({ error: expect.stringContaining('can no longer be paid') })
    }
  })
})
