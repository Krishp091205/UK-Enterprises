import { beforeEach, describe, expect, it, vi } from 'vitest'
import { memoryDb } from '../../support/memoryDb'

// Added 29 Dec after the break-and-recheck: a failed enquiry or reservation could be shown as sent and no test noticed.
let m: ReturnType<typeof memoryDb>
vi.mock('next/cache', () => ({ revalidatePath: () => {} }))
vi.mock('@/lib/accounts/auth', () => ({ requireRole: async () => ({ id: 'me', role: 'buyer', status: 'approved' }) }))
vi.mock('@/lib/orders/reservations', () => ({ releaseExpiredReservations: async () => {} }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => m.db }))
const { reserve, sendEnquiry } = await import('@/app/stone/[id]/actions')
const { saveStoneCore } = await import('@/lib/stones/savedStones')
const ID = '11111111-1111-4111-8111-111111111111'
const junk = ['nope', '', null, undefined, 7, { a: 1 }, [ID]]

beforeEach(() => { m = memoryDb({}) })

describe('enquiries', () => {
  const failing = (e: { message: string; code?: string }) => { m = memoryDb({}, { errors: { enquiries: e } }); return sendEnquiry(ID, 'Is it available?') }
  it('is stored under the signed-in buyer', async () => {
    expect(await sendEnquiry(ID, ' Is it available? ')).toEqual({ ok: true })
    expect(m.tables.enquiries).toEqual([{ stone_id: ID, buyer_id: 'me', message: 'Is it available?' }])
  })
  it('says what went wrong instead of "sent"', async () => {
    expect(await failing({ message: 'duplicate key', code: '23505' })).toEqual({ error: expect.stringMatching(/already asked/) })
    expect(await failing({ message: 'enquiry rate limit reached' })).toEqual({ error: expect.stringMatching(/last hour/) })
    expect(await failing({ message: 'down' })).toEqual({ error: expect.stringMatching(/could not be sent/) })
  })
  it('refuses a stone id that is not an id, without asking the database', async () => {
    for (const id of junk) expect(await sendEnquiry(id as never, 'Hi')).toEqual({ error: 'Invalid request.' })
    expect(m.tables.enquiries).toBeUndefined()
  })
})

describe('reservations', () => {
  const failing = (message: string) => { m = memoryDb({}, { errors: { 'rpc.reserve_stone': { message } } }); return reserve(ID) }
  it('says what went wrong instead of "reserved"', async () => {
    expect(await reserve(ID)).toEqual({ ok: true })
    expect(await failing('reservation limit reached')).toEqual({ error: expect.stringMatching(/already hold 3/) })
    expect(await failing('stone not available')).toEqual({ error: expect.stringMatching(/no longer available/) })
    expect(await failing('down')).toEqual({ error: expect.stringMatching(/could not be made/) })
  })
  it('refuses a stone id that is not an id, without asking the database', async () => {
    for (const id of junk) expect(await reserve(id as never)).toEqual({ error: 'Invalid request.' })
    expect(m.rpcCalls).toEqual([])
  })
})

describe('saved stones', () => {
  it('removing one says so when it failed', async () => {
    m = memoryDb({ saved_stones: [{ buyer_id: 'me', stone_id: ID }] }, { errors: { 'saved_stones.delete': { message: 'down' } } })
    expect(await saveStoneCore(m.db, 'me', ID, false)).toHaveProperty('error')
  })
})
