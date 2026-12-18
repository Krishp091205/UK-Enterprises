import { afterAll, beforeAll, describe, expect, it } from 'vitest'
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
    const { data } = await buyer.from('listed_stones').select('title,carat').eq('id', o!.stone_id).maybeSingle()
    expect(data).toEqual({ title: 'pay-test', carat: 1 })
    const other = await asUser('open_buyer')
    expect((await other.from('listed_stones').select('title').eq('id', o!.stone_id).maybeSingle()).data).toBeNull()
    expect((await (await asUser('anon')).from('listed_stones').select('title').eq('id', o!.stone_id).maybeSingle()).data).toBeNull()
  })
})

const demoCheckout = (on: boolean) => service().from('payment_settings').update({ demo_checkout: on }).eq('id', true)

describe('pay_demo', () => {
  beforeAll(async () => { await demoCheckout(true) })
  afterAll(async () => { await demoCheckout(true) }) // the local demo keeps it on

  it('refuses everyone while the demo checkout is off', async () => {
    const { buyer, id } = await order()
    await demoCheckout(false)
    const res = await buyer.rpc('pay_demo', { order_id: id, method: 'upi' })
    await demoCheckout(true)
    expect(res.error?.message).toMatch(/order not payable/)
  })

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
    const { data: row } = await buyer.from('buyer_orders').select('status,payment_ref').eq('id', id).single()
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

describe('admin_confirm_payment', () => {
  it('lets an admin mark an awaiting order paid with a reference, once', async () => {
    const { id } = await order()
    const admin = await asUser('admin')
    expect((await admin.rpc('admin_confirm_payment', { order_id: id, ref: '  UPI 123456  ' })).error).toBeNull()
    const { data } = await service().from('orders').select('status,payment_ref').eq('id', id).single()
    expect(data).toEqual({ status: 'paid', payment_ref: 'UPI 123456' })
    expect((await admin.rpc('admin_confirm_payment', { order_id: id, ref: 'again' })).error?.message).toMatch(/order not payable/)
  })

  it('refuses buyers, sellers, anon and an empty or long reference', async () => {
    const { buyer, id } = await order()
    const admin = await asUser('admin')
    for (const c of [buyer, await asUser('seller'), await asUser('anon')])
      expect((await c.rpc('admin_confirm_payment', { order_id: id, ref: 'x' })).error).not.toBeNull()
    expect((await admin.rpc('admin_confirm_payment', { order_id: id, ref: '   ' })).error?.message).toMatch(/bad reference/)
    expect((await admin.rpc('admin_confirm_payment', { order_id: id, ref: 'x'.repeat(101) })).error?.message).toMatch(/bad reference/)
    const { data } = await service().from('orders').select('status').eq('id', id).single()
    expect(data!.status).toBe('awaiting_payment')
  })

  it('does not let a buyer change payment settings', async () => {
    const buyer = await asUser('open_buyer')
    await buyer.from('payment_settings').update({ demo_checkout: false }).eq('id', true)
    const { data } = await service().from('payment_settings').select('demo_checkout').single()
    expect(data!.demo_checkout).toBe(true)
  })
})
