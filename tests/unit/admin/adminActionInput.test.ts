import { beforeEach, describe, expect, it, vi } from 'vitest'

// Added 29 Dec after the break-and-recheck: every admin action must refuse a bad id before it asks the database
// (until now only "verify" was tested), and only a real "false" may reject a seller.
const used = vi.fn()
const db = new Proxy({}, { get: (_, k) => k === 'then' ? undefined : (...a: unknown[]) => { used(k, a); throw new Error('database should not be asked') } })
const seller = vi.fn<(...a: unknown[]) => Promise<{ ok: true }>>(async () => ({ ok: true }))
vi.mock('next/cache', () => ({ revalidatePath: () => {} }))
vi.mock('@/lib/accounts/auth', () => ({ requireRole: async () => ({ id: 'a1', role: 'admin', status: 'approved' }) }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => db }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => db }))
vi.mock('@/lib/admin/admin', async (orig) => ({ ...(await orig<typeof import('@/lib/admin/admin')>()), approveSellerCore: seller }))
const a = await import('@/app/admin/actions')
const c = await import('@/app/admin/collectors/actions')
const ID = '11111111-1111-4111-8111-111111111111'

beforeEach(() => { used.mockClear(); seller.mockClear() })

describe('admin actions with a bad id', () => {
  const actions: [string, (id: never) => Promise<unknown>][] = [
    ['approveSeller', (id) => a.approveSeller(id)], ['verifyStone', (id) => a.verifyStone(id, 'open', '', 1)],
    ['rejectStone', (id) => a.rejectStone(id, 'cloudy')], ['replyEnquiry', (id) => a.replyEnquiry(id, 'Hi')],
    ['createOrder', (id) => a.createOrder(id, 5000)], ['releaseReservation', (id) => a.releaseReservation(id)],
    ['markPayout', (id) => a.markPayout(id)], ['cancelOrder', (id) => a.cancelOrder(id)], ['confirmPayment', (id) => a.confirmPayment(id, 'UTR1')],
    ['approveApplication', (id) => c.approveApplication(id)], ['rejectApplication', (id) => c.rejectApplication(id)],
  ]
  for (const [name, run] of actions) {
    it(`${name} refuses it without asking the database`, async () => {
      for (const bad of ['nope', `${ID}x`, '', null, undefined, 5, { eq: 1 }]) expect(await run(bad as never)).toEqual({ error: 'Invalid request.' })
      expect(used).not.toHaveBeenCalled()
      expect(seller).not.toHaveBeenCalled()
    })
  }
})

describe('approve or reject a seller', () => {
  it('passes the choice on as made', async () => {
    await a.approveSeller(ID, false)
    await a.approveSeller(ID, true)
    expect(seller.mock.calls.map((x) => x[2])).toEqual([false, true])
  })
})
