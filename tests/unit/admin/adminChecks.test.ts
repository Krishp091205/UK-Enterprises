import { describe, expect, it, vi } from 'vitest'

// Added 21 Dec after the break-and-recheck: dropping the id check on verify, the tier list, or the order amount cap
// went unnoticed (the database refuses some of these too, but the app should not send them).
const used = vi.fn()
const db = new Proxy({}, { get: () => (...a: unknown[]) => { used(a); throw new Error('database should not be asked') } })
vi.mock('next/cache', () => ({ revalidatePath: () => {} }))
vi.mock('@/lib/accounts/auth', () => ({ requireRole: async () => ({ id: 'a1', role: 'admin', status: 'approved' }) }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => db }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => db }))
const { verifyStone } = await import('@/app/admin/actions')
const { verifyStoneCore, createOrderCore } = await import('@/lib/admin/admin')
const ID = '11111111-1111-4111-8111-111111111111'

describe('admin checks before the database', () => {
  it('verify refuses an id that is not a uuid', async () => {
    expect(await verifyStone('nope', 'open', '', 1)).toEqual({ error: 'Invalid request.' })
    expect(used).not.toHaveBeenCalled()
  })
  it('verify refuses a call that does not say which version was checked', async () => {
    for (const r of [undefined, null, '1', 1.5, Number.NaN]) expect(await verifyStone(ID, 'open', '', r as never)).toEqual({ error: 'Invalid request.' })
    expect(used).not.toHaveBeenCalled()
  })
  it('verify takes only the open or collector tier', async () => {
    for (const tier of ['private', 'admin', '', 'OPEN']) expect(await verifyStoneCore(db as never, ID, tier, null, 1)).toEqual({ error: 'Choose a tier.' })
    expect(used).not.toHaveBeenCalled()
  })
  it('an order amount over 1,000,000,000,000 rupees is refused', async () => {
    expect(await createOrderCore(db as never, ID, 1e12 + 1)).toHaveProperty('error')
    expect(used).not.toHaveBeenCalled()
  })
})
