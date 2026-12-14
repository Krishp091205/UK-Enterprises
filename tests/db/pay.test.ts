import { describe, expect, it } from 'vitest'
import { asUser, service, userId } from './helpers'

async function order() {
  const seller = await asUser('seller')
  const buyer = await asUser('open_buyer')
  const svc = service()
  const { data: stone } = await svc.from('stones').insert({
    seller_id: await userId(seller), title: 'pay-test', category: 'gem', nature: 'natural',
    carat: 1, clarity: 'VS1', status: 'verified', price_inr: 100000,
  }).select('id').single()
  const { data: o, error } = await svc.from('orders').insert({
    stone_id: stone!.id, buyer_id: await userId(buyer), amount_inr: 100000, commission_inr: 5000,
  }).select('id').single()
  expect(error).toBeNull()
  return { buyer, id: o!.id as string }
}

describe('buyer access to ordered stones', () => {
  it('lets the buyer, and only them, read a sold stone they ordered', async () => {
    const { buyer, id } = await order()
    const svc = service()
    const { data: o } = await svc.from('orders').select('stone_id').eq('id', id).single()
    await svc.from('stones').update({ status: 'sold' }).eq('id', o!.stone_id)
    const { data } = await buyer.from('stones').select('title,carat').eq('id', o!.stone_id).maybeSingle()
    expect(data).toEqual({ title: 'pay-test', carat: 1 })
    const other = await asUser('open_buyer')
    expect((await other.from('stones').select('title').eq('id', o!.stone_id).maybeSingle()).data).toBeNull()
    expect((await (await asUser('anon')).from('stones').select('title').eq('id', o!.stone_id).maybeSingle()).data).toBeNull()
  })
})

describe('pay_demo', () => {
  it('refuses a buyer who is not approved', async () => {
    const { buyer, id } = await order()
    await service().from('profiles').update({ status: 'pending' }).eq('id', await userId(buyer))
    expect((await buyer.rpc('pay_demo', { order_id: id, method: 'upi' })).error?.message).toMatch(/order not payable/)
  })

  it('lets the buyer pay their awaiting order once', async () => {
    const { buyer, id } = await order()
    const { data, error } = await buyer.rpc('pay_demo', { order_id: id, method: 'upi' })
    expect(error).toBeNull()
    expect(data).toMatch(/^DEMO-[0-9A-F]{10}$/)
    const { data: row } = await buyer.from('orders').select('status,payment_ref').eq('id', id).single()
    expect(row).toEqual({ status: 'paid', payment_ref: data })
    const again = await buyer.rpc('pay_demo', { order_id: id, method: 'card' })
    expect(again.error?.message).toMatch(/order not payable/)
  })

  it('refuses another buyer, bad methods and anon', async () => {
    const { buyer, id } = await order()
    const other = await asUser('open_buyer')
    expect((await other.rpc('pay_demo', { order_id: id, method: 'upi' })).error).not.toBeNull()
    expect((await buyer.rpc('pay_demo', { order_id: id, method: 'bitcoin' })).error).not.toBeNull()
    expect((await (await asUser('anon')).rpc('pay_demo', { order_id: id, method: 'upi' })).error).not.toBeNull()
    const { data } = await service().from('orders').select('status').eq('id', id).single()
    expect(data!.status).toBe('awaiting_payment')
  })
})
