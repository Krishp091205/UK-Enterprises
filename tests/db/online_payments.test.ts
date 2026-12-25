import { describe, expect, it } from 'vitest'
import { asUser, service, userId } from './helpers'

// Migration 0025 (24 Dec): online payments, built but switched off.
async function order(amount = 5000) {
  const seller = await asUser('seller')
  const buyer = await asUser('open_buyer')
  const svc = service()
  const { data: stone } = await svc.from('stones').insert({
    seller_id: await userId(seller), title: 'online-pay-test', category: 'gem', nature: 'natural',
    carat: 1, clarity: 'VS1', status: 'verified', price_inr: amount,
  }).select('id').single()
  const bid = await userId(buyer)
  const { data: o, error } = await svc.from('orders').insert({
    stone_id: stone!.id, buyer_id: bid, amount_inr: amount, commission_inr: 250,
  }).select('id').single()
  expect(error).toBeNull()
  return { buyer, bid, id: o!.id as string }
}
const link = (orderId: string, buyerId: string, linkId: string, amount = 5000) => service().from('online_payments').insert({
  order_id: orderId, buyer_id: buyerId, link_id: linkId, link_url: 'https://rzp.io/i/test', amount_inr: amount,
  expires_at: new Date(Date.now() + 3600_000).toISOString(),
})

describe('online payments (migration 0025)', () => {
  it('ships switched off', async () => {
    const { data } = await service().from('payment_settings').select('online_checkout').single()
    expect(data).toEqual({ online_checkout: false })
  })
  it('buyers read only their own rows and cannot write; visitors read nothing', async () => {
    const { buyer, bid, id } = await order()
    expect((await link(id, bid, `plink_${id}`)).error).toBeNull()
    expect((await buyer.from('online_payments').select('link_id').eq('order_id', id)).data).toHaveLength(1)
    const other = await asUser('open_buyer')
    expect((await other.from('online_payments').select('link_id').eq('order_id', id)).data).toHaveLength(0)
    expect((await (await asUser('anon')).from('online_payments').select('link_id')).error).not.toBeNull()
    expect((await buyer.from('online_payments').update({ status: 'paid' }).eq('order_id', id).select()).data ?? []).toHaveLength(0)
    expect((await buyer.from('online_payments').insert({ order_id: id, buyer_id: bid, link_id: 'x', link_url: 'https://rzp.io/x', amount_inr: 1, expires_at: new Date().toISOString() })).error).not.toBeNull()
  })
  it('allows one open link per order', async () => {
    const { bid, id } = await order()
    expect((await link(id, bid, `plink_a_${id}`)).error).toBeNull()
    expect((await link(id, bid, `plink_b_${id}`)).error?.code).toBe('23505')
  })
  it('only the server records a payment; the right amount is paid, any other is amount_mismatch; repeats change nothing', async () => {
    const { buyer, bid, id } = await order()
    await link(id, bid, `plink_ok_${id}`)
    const args = { p_link_id: `plink_ok_${id}`, p_payment_id: 'pay_1', p_amount_paise: 500000, p_currency: 'INR' }
    expect((await buyer.rpc('record_online_payment', args)).error).not.toBeNull()
    expect((await service().rpc('record_online_payment', args)).data).toBe('paid')
    expect((await service().rpc('record_online_payment', { ...args, p_payment_id: 'pay_2', p_amount_paise: 1 })).data).toBe('paid')
    const { data: row } = await service().from('online_payments').select('status,provider_payment_id').eq('link_id', `plink_ok_${id}`).single()
    expect(row).toEqual({ status: 'paid', provider_payment_id: 'pay_1' })
    // the order itself waits for an admin
    expect((await service().from('orders').select('status').eq('id', id).single()).data).toEqual({ status: 'awaiting_payment' })

    const two = await order()
    await link(two.id, two.bid, `plink_short_${two.id}`)
    expect((await service().rpc('record_online_payment', { ...args, p_link_id: `plink_short_${two.id}`, p_amount_paise: 499900 })).data).toBe('amount_mismatch')
    expect((await service().rpc('record_online_payment', { ...args, p_link_id: 'plink_never_made' })).error?.message).toContain('unknown payment link')
  })
})

// Migration 0026 (25 Dec): no payment record is lost when an order is cancelled, and a second payment is flagged.
describe('online payment safety (migration 0026)', () => {
  it('a second payment for the same order, or one after the order was marked paid, is recorded as duplicate', async () => {
    const { bid, id } = await order()
    await link(id, bid, `plink_d1_${id}`)
    const args = { p_link_id: `plink_d1_${id}`, p_payment_id: 'pay_d1', p_amount_paise: 500000, p_currency: 'INR' }
    expect((await service().rpc('record_online_payment', args)).data).toBe('paid')
    await service().from('online_payments').update({ status: 'paid' }).eq('link_id', `plink_d1_${id}`)
    const { error } = await service().from('online_payments').insert({
      order_id: id, buyer_id: bid, link_id: `plink_d2_${id}`, link_url: 'https://rzp.io/i/test', amount_inr: 5000,
      expires_at: new Date(Date.now() + 3600_000).toISOString(),
    })
    expect(error).toBeNull()
    expect((await service().rpc('record_online_payment', { ...args, p_link_id: `plink_d2_${id}`, p_payment_id: 'pay_d2' })).data).toBe('duplicate')

    const two = await order()
    await link(two.id, two.bid, `plink_d3_${two.id}`)
    await service().from('orders').update({ status: 'paid', payment_ref: 'UTR1' }).eq('id', two.id)
    expect((await service().rpc('record_online_payment', { ...args, p_link_id: `plink_d3_${two.id}`, p_payment_id: 'pay_d3' })).data).toBe('duplicate')
  })
  it('an admin cannot cancel an order with an online payment or an open link; closed links go with the order', async () => {
    const admin = await asUser('admin')
    const paid = await order()
    await link(paid.id, paid.bid, `plink_c1_${paid.id}`)
    await service().rpc('record_online_payment', { p_link_id: `plink_c1_${paid.id}`, p_payment_id: 'pay_c1', p_amount_paise: 500000, p_currency: 'INR' })
    expect((await admin.rpc('admin_cancel_order', { order_id: paid.id })).error?.message).toContain('online payment')

    const open = await order()
    await link(open.id, open.bid, `plink_c2_${open.id}`)
    expect((await admin.rpc('admin_cancel_order', { order_id: open.id })).error?.message).toContain('open payment link')
    await service().from('online_payments').update({ status: 'cancelled' }).eq('link_id', `plink_c2_${open.id}`)
    expect((await admin.rpc('admin_cancel_order', { order_id: open.id })).error).toBeNull()
  })
})
