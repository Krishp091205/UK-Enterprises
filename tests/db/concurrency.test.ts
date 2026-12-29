import { describe, expect, it } from 'vitest'
import { asUser, service, userId } from './helpers'
import { confirmPaymentCore, createOrderCore, markPayoutCore } from '../../src/lib/admin/admin'

// Many people pressing at the same moment, as on a busy day or a double click.
async function stone() {
  const seller = await asUser('seller')
  const { data } = await service().from('stones').insert({
    seller_id: await userId(seller), title: 'race-test', category: 'gem', nature: 'natural',
    carat: 1, clarity: 'VS1', status: 'verified', price_inr: 100000,
  }).select('id').single()
  return data!.id as string
}
const ok = (rs: { error: unknown }[]) => rs.filter((r) => !r.error).length

describe('at the same moment', () => {
  it('only one of five buyers reserves the same stone', async () => {
    const id = await stone()
    const buyers = await Promise.all(Array.from({ length: 5 }, () => asUser('open_buyer')))
    const rs = await Promise.all(buyers.map((b) => b.rpc('reserve_stone', { stone: id })))
    expect(ok(rs)).toBe(1)
    const { count } = await service().from('enquiries').select('id', { count: 'exact', head: true }).eq('stone_id', id).eq('kind', 'reservation')
    expect(count).toBe(1)
  })

  it('one buyer reserving five stones at once still stops at three', async () => {
    const buyer = await asUser('open_buyer')
    const ids = await Promise.all(Array.from({ length: 5 }, () => stone()))
    const rs = await Promise.all(ids.map((id) => buyer.rpc('reserve_stone', { stone: id })))
    expect(ok(rs)).toBe(3)
  })

  it('an order made twice at once, then paid and paid out twice at once, happens once each', async () => {
    const admin = await asUser('admin')
    const buyer = await asUser('open_buyer')
    const id = await stone()
    const { data: enq } = await buyer.rpc('reserve_stone', { stone: id })
    const made = await Promise.all([createOrderCore(admin, enq as string, 1000), createOrderCore(admin, enq as string, 1000)])
    expect(made.filter((r) => 'ok' in r)).toHaveLength(1)
    const { data: orders } = await service().from('orders').select('id').eq('stone_id', id)
    expect(orders).toHaveLength(1)
    const order = orders![0].id as string
    const paid = await Promise.all([confirmPaymentCore(admin, order, 'REF-1'), confirmPaymentCore(admin, order, 'REF-2')])
    expect(paid.filter((r) => 'ok' in r)).toHaveLength(1)
    await markPayoutCore(admin, order)
    const out = await Promise.all([markPayoutCore(admin, order), markPayoutCore(admin, order)])
    expect(out.filter((r) => 'ok' in r)).toHaveLength(1)
    const { data: o } = await service().from('orders').select('status').eq('id', order).single()
    expect(o!.status).toBe('paid_out')
  })
})

describe('repeat enquiries', () => {
  it('three enquiries on one stone at once leave one open, and a new one is allowed after the reply', async () => {
    const buyer = await asUser('open_buyer')
    const admin = await asUser('admin')
    const id = await stone()
    const me = await userId(buyer)
    const rs = await Promise.all([1, 2, 3].map(() => buyer.from('enquiries').insert({ stone_id: id, buyer_id: me, message: 'hi' })))
    expect(ok(rs)).toBe(1)
    expect(rs.filter((r) => r.error).every((r) => r.error!.code === '23505')).toBe(true)
    const { data: open } = await service().from('enquiries').select('id').eq('stone_id', id).eq('buyer_id', me).eq('status', 'open')
    expect(open).toHaveLength(1)
    await admin.from('enquiries').update({ admin_reply: 'Yes', status: 'replied' }).eq('id', open![0].id)
    const again = await buyer.from('enquiries').insert({ stone_id: id, buyer_id: me, message: 'one more' })
    expect(again.error).toBeNull()
  })
})
