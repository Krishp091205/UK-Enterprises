import { describe, expect, it, vi } from 'vitest'

// 25 Dec break-and-recheck: an admin cancelling an order first closes its online payment links, and the
// database's new refusals (migration 0026) read as plain messages.
const rpc = vi.fn(async () => ({ data: null, error: null }))
const blocked = vi.fn(async (): Promise<string | null> => null)
vi.mock('next/cache', () => ({ revalidatePath: () => {} }))
vi.mock('@/lib/accounts/auth', () => ({ requireRole: async () => ({ id: 'admin-1' }) }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ rpc }) }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({}) }))
vi.mock('@/lib/payments/online', () => ({ closeLinksBeforeCancel: blocked }))
const { cancelOrder } = await import('@/app/admin/actions')
const { cancelOrderCore } = await import('@/lib/admin/admin')

const ID = '11111111-1111-4111-8111-111111111111'
const rpcDb = (message: string) => ({ rpc: async () => ({ data: null, error: { message, code: 'P0001' } }) })

describe('cancelling an order with online payments', () => {
  it('closes open links first, and cancels nothing when that is refused', async () => {
    blocked.mockResolvedValueOnce('This order has an online payment. Confirm it, or refund it in Razorpay, before cancelling.')
    expect(await cancelOrder(ID)).toEqual({ error: expect.stringContaining('online payment') })
    expect(rpc).not.toHaveBeenCalled()
  })
  it('cancels the order once the links are closed', async () => {
    expect(await cancelOrder(ID)).toEqual({ ok: true })
    expect(blocked).toHaveBeenCalledWith(expect.objectContaining({ orderId: ID }))
    expect(rpc).toHaveBeenCalledWith('admin_cancel_order', { order_id: ID })
  })
  it('reads the database refusals from migration 0026 as plain messages', async () => {
    expect(await cancelOrderCore(rpcDb('order has an online payment') as never, ID)).toEqual({ error: expect.stringContaining('refund it in Razorpay') })
    expect(await cancelOrderCore(rpcDb('order has an open payment link') as never, ID)).toEqual({ error: expect.stringContaining('open online payment link') })
  })
})
