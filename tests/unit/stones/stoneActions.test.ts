import { beforeEach, describe, expect, it, vi } from 'vitest'

// Added 21 Dec after the break-and-recheck: the enquiry length limits could be dropped without any test failing.
const insert = vi.fn(async () => ({ error: null }))
vi.mock('next/cache', () => ({ revalidatePath: () => {} }))
vi.mock('@/lib/accounts/auth', () => ({ requireRole: async () => ({ id: 'b1', role: 'buyer', status: 'approved' }) }))
vi.mock('@/lib/orders/reservations', () => ({ releaseExpiredReservations: async () => {} }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ from: () => ({ insert }) }) }))
const ID = '11111111-1111-4111-8111-111111111111'
const { sendEnquiry } = await import('@/app/stone/[id]/actions')

describe('sendEnquiry', () => {
  beforeEach(() => insert.mockClear())
  it('refuses an empty or blank message without saving anything', async () => {
    for (const m of ['', '   ']) expect(await sendEnquiry(ID, m)).toHaveProperty('error')
    expect(insert).not.toHaveBeenCalled()
  })
  it('refuses a message over 1000 characters and takes one of exactly 1000', async () => {
    expect(await sendEnquiry(ID, 'a'.repeat(1001))).toHaveProperty('error')
    expect(insert).not.toHaveBeenCalled()
    expect(await sendEnquiry(ID, 'a'.repeat(1000))).toEqual({ ok: true })
    expect(insert).toHaveBeenCalledWith({ stone_id: ID, buyer_id: 'b1', message: 'a'.repeat(1000) })
  })
})
