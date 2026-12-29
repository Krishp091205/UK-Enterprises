import { describe, expect, it } from 'vitest'
import { cancelOrderCore, confirmPaymentCore, createOrderCore, rejectStoneCore, verifyStoneCore } from '@/lib/admin/admin'

const ID = '11111111-1111-4111-8111-111111111111'
const noRows = { eq: () => noRows, select: async () => ({ data: [], error: null }) }
const checkedDb = { from: () => ({ update: () => noRows }) }
const rpcDb = (message: string) => ({ rpc: async () => ({ data: null, error: { message, code: 'P0001' } }) })

describe('two admins at once', () => {
  it('verify after the other admin checked the stone asks for a reload', async () => {
    expect(await verifyStoneCore(checkedDb as never, ID, 'open', null, 1)).toEqual({ error: expect.stringContaining('Reload the page') })
  })
  it('reject after the other admin checked the stone says it is not waiting', async () => {
    const r = await rejectStoneCore(checkedDb as never, ID, 'cloudy')
    expect(r).toHaveProperty('error')
    expect(r).not.toEqual({ ok: true })
  })
  it('marking an order paid twice is refused the second time', async () => {
    expect(await confirmPaymentCore(rpcDb('order not payable') as never, ID, 'UTR123')).toEqual({ error: 'Only orders awaiting payment can be marked paid.' })
  })
  it('cancelling an order the other admin already marked paid is refused', async () => {
    expect(await cancelOrderCore(rpcDb('order not cancellable') as never, ID)).toEqual({ error: 'Only orders awaiting payment can be cancelled.' })
  })
  it('a second order on the same stone is refused', async () => {
    expect(await createOrderCore(rpcDb('stone has an unfinished order') as never, ID, 5000)).toEqual({ error: 'This stone already has an unfinished order.' })
    expect(await createOrderCore(rpcDb('enquiry closed') as never, ID, 5000)).toEqual({ error: 'This enquiry is already closed.' })
  })
  it('order amounts that are not whole rupees never reach the database', async () => {
    const db = { rpc: () => { throw new Error('database should not be asked') } }
    for (const amount of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) expect(await createOrderCore(db as never, ID, amount)).toHaveProperty('error')
  })
})
