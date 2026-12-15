import { beforeEach, describe, expect, it, vi } from 'vitest'

let result: { data: unknown; error: { message: string } | null }
vi.mock('next/cache', () => ({ revalidatePath: () => {} }))
vi.mock('@/lib/auth', () => ({ requireRole: async () => ({}) }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ rpc: async () => result }) }))
const { payDemo } = await import('@/app/pay/[orderId]/actions')

describe('payDemo messages', () => {
  beforeEach(() => { result = { data: null, error: null } })
  it('returns the reference when paid', async () => {
    result = { data: 'DEMO-1', error: null }
    expect(await payDemo('o', 'upi')).toEqual({ ref: 'DEMO-1' })
  })
  it('says the order cannot be paid when the database refuses it', async () => {
    result = { data: null, error: { message: 'order not payable' } }
    expect(await payDemo('o', 'upi')).toEqual({ error: expect.stringContaining('can no longer be paid') })
  })
  it('says try again, not "can no longer be paid", on a fault', async () => {
    for (const message of ['permission denied for function pay_demo', 'fetch failed']) {
      result = { data: null, error: { message } }
      expect(await payDemo('o', 'upi')).toEqual({ error: expect.stringContaining('Try again') })
    }
  })
})
