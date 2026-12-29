import { describe, expect, it } from 'vitest'
import { asUser, service, userId } from './helpers'
import { createOrderCore, markPayoutCore, releaseReservationCore } from '../../src/lib/admin/admin'

async function stone(status = 'verified') {
  const seller = await asUser('seller')
  const { data } = await service().from('stones').insert({
    seller_id: await userId(seller), title: 'resv-test', category: 'gem', nature: 'natural',
    carat: 1, clarity: 'VS1', status, price_inr: 100000,
  }).select('id').single()
  return data!.id as string
}
const stoneStatus = async (id: string) => (await service().from('stones').select('status').eq('id', id).single()).data!.status
const enqStatus = async (id: string) => (await service().from('enquiries').select('status').eq('id', id).single()).data!.status

describe('reservation identity', () => {
  it('stops a buyer forging a reservation enquiry', async () => {
    const buyer = await asUser('open_buyer')
    const id = await stone()
    const { error } = await buyer.from('enquiries').insert({ stone_id: id, buyer_id: await userId(buyer), message: 'x', kind: 'reservation' })
    expect(error).not.toBeNull()
    const ok = await buyer.from('enquiries').insert({ stone_id: id, buyer_id: await userId(buyer), message: 'x' })
    expect(ok.error).toBeNull()
  })

  it('does not let B convert a plain enquiry while A holds the reservation; converting A closes B', async () => {
    const admin = await asUser('admin')
    const a = await asUser('open_buyer')
    const b = await asUser('open_buyer')
    const id = await stone()
    const { data: ra, error } = await a.rpc('reserve_stone', { stone: id })
    expect(error).toBeNull()
    const { data: eb } = await b.from('enquiries').insert({ stone_id: id, buyer_id: await userId(b), message: 'hi' }).select('id').single()
    const r = await createOrderCore(admin, eb!.id, 1000)
    expect(r).toHaveProperty('error')
    const { count } = await service().from('orders').select('id', { count: 'exact', head: true }).eq('stone_id', id)
    expect(count).toBe(0)
    expect(await createOrderCore(admin, ra as string, 1000)).toEqual({ ok: true })
    expect(await enqStatus(eb!.id)).toBe('closed')
    expect(await enqStatus(ra as string)).toBe('closed')
  })

  it('release closes the reservation enquiry and frees A hold count', async () => {
    const admin = await asUser('admin')
    const a = await asUser('open_buyer')
    const ids = [await stone(), await stone(), await stone(), await stone()]
    for (const i of ids.slice(0, 3)) expect((await a.rpc('reserve_stone', { stone: i })).error).toBeNull()
    expect((await a.rpc('reserve_stone', { stone: ids[3] })).error?.message).toMatch(/reservation limit/)
    expect(await releaseReservationCore(admin, ids[0])).toEqual({ ok: true })
    const { data } = await service().from('enquiries').select('status').eq('stone_id', ids[0]).eq('kind', 'reservation')
    expect(data).toEqual([{ status: 'closed' }])
    expect((await a.rpc('reserve_stone', { stone: ids[3] })).error).toBeNull()
  })

  it('mark payout to paid_out sets sold atomically', async () => {
    const admin = await asUser('admin')
    const a = await asUser('open_buyer')
    const id = await stone()
    const { data: enq } = await a.rpc('reserve_stone', { stone: id })
    await createOrderCore(admin, enq as string, 1000)
    const svc = service()
    const { data: o } = await svc.from('orders').select('id').eq('stone_id', id).single()
    await svc.from('orders').update({ status: 'paid' }).eq('id', o!.id)
    expect(await markPayoutCore(admin, o!.id)).toEqual({ ok: true })
    expect(await stoneStatus(id)).toBe('reserved')
    expect(await markPayoutCore(admin, o!.id)).toEqual({ ok: true })
    expect(await stoneStatus(id)).toBe('sold')
    expect(await markPayoutCore(admin, o!.id)).toHaveProperty('error')
  })
})

describe('reservation time limit (migration 0018)', () => {
  const age = (enq: string, hours: number) =>
    service().from('enquiries').update({ created_at: new Date(Date.now() - hours * 3600_000).toISOString() }).eq('id', enq)

  it('puts a stone back on sale once its hold is older than the limit, and leaves newer holds', async () => {
    const buyer = await asUser('open_buyer')
    const [oldId, newId] = [await stone(), await stone()]
    const { data: oldEnq } = await buyer.rpc('reserve_stone', { stone: oldId })
    const { data: newEnq } = await buyer.rpc('reserve_stone', { stone: newId })
    await age(oldEnq as string, 25)
    await age(newEnq as string, 23)
    const { error } = await service().rpc('release_expired_reservations', { p_hours: 24 })
    expect(error).toBeNull()
    expect(await stoneStatus(oldId)).toBe('verified')
    expect(await enqStatus(oldEnq as string)).toBe('closed')
    expect(await stoneStatus(newId)).toBe('reserved')
    expect(await enqStatus(newEnq as string)).toBe('open')
  })

  it('keeps a stone that already has an order, and only the server may run it', async () => {
    const admin = await asUser('admin')
    const buyer = await asUser('open_buyer')
    const id = await stone()
    const { data: enq } = await buyer.rpc('reserve_stone', { stone: id })
    expect(await createOrderCore(admin, enq as string, 1000)).toEqual({ ok: true })
    await age(enq as string, 48)
    await service().rpc('release_expired_reservations', { p_hours: 24 })
    expect(await stoneStatus(id)).toBe('reserved')
    for (const c of [buyer, admin]) expect((await c.rpc('release_expired_reservations', { p_hours: 24 })).error).not.toBeNull()
  })
})
