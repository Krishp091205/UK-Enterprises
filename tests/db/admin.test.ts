import { describe, expect, it } from 'vitest'
import { asUser, service, userId } from './helpers'
import {
  cancelOrderCore, createOrderCore, createPrivateSupplierCore, markPayoutCore, releaseReservationCore, verifyStoneCore, rejectStoneCore, replyEnquiryCore,
} from '../../src/lib/admin/admin'

async function setup(stoneStatus = 'verified') {
  const admin = await asUser('admin')
  const seller = await asUser('seller')
  const buyer = await asUser('open_buyer')
  const svc = service()
  const { data: stone } = await svc.from('stones').insert({
    seller_id: await userId(seller), title: 'admin-test', category: 'gem', nature: 'natural',
    carat: 1, clarity: 'VS1', status: stoneStatus, price_inr: 353600,
  }).select('id').single()
  const { data: enq } = await svc.from('enquiries').insert({
    stone_id: stone!.id, buyer_id: await userId(buyer), message: 'hello',
  }).select('id').single()
  return { admin, buyer, stoneId: stone!.id as string, enqId: enq!.id as string }
}
const stoneStatus = async (id: string) => (await service().from('stones').select('status').eq('id', id).single()).data!.status

describe('createOrder', () => {
  it('computes commission, reserves the stone and closes the enquiry', async () => {
    const { admin, stoneId, enqId } = await setup()
    expect(await createOrderCore(admin, enqId, 353600)).toEqual({ ok: true })
    const { data: o } = await service().from('orders').select('amount_inr,commission_inr,status').eq('stone_id', stoneId).single()
    expect(o).toEqual({ amount_inr: 353600, commission_inr: 17680, status: 'awaiting_payment' })
    expect(await stoneStatus(stoneId)).toBe('reserved')
    expect((await service().from('enquiries').select('status').eq('id', enqId).single()).data!.status).toBe('closed')
  })
  it('refuses a sold stone and a bad amount', async () => {
    const { admin, stoneId, enqId } = await setup('sold')
    expect(await createOrderCore(admin, enqId, 1000)).toHaveProperty('error')
    await service().from('stones').update({ status: 'verified' }).eq('id', stoneId)
    expect(await createOrderCore(admin, enqId, 0)).toHaveProperty('error')
    expect(await createOrderCore(admin, enqId, 10.5)).toHaveProperty('error')
    expect(await createOrderCore(admin, enqId, 2e12)).toHaveProperty('error')
  })
  it('refuses a stone with an unfinished order', async () => {
    const { admin, stoneId, enqId } = await setup()
    expect(await createOrderCore(admin, enqId, 1000)).toEqual({ ok: true })
    await service().from('enquiries').update({ status: 'open' }).eq('id', enqId)
    expect(await createOrderCore(admin, enqId, 1000)).toHaveProperty('error')
    const { count } = await service().from('orders').select('id', { count: 'exact', head: true }).eq('stone_id', stoneId)
    expect(count).toBe(1)
  })
  it('does nothing for a non-admin', async () => {
    const { buyer, stoneId, enqId } = await setup()
    expect(await createOrderCore(buyer, enqId, 1000)).toHaveProperty('error')
    const { count } = await service().from('orders').select('id', { count: 'exact', head: true }).eq('stone_id', stoneId)
    expect(count).toBe(0)
    expect(await stoneStatus(stoneId)).toBe('verified')
  })
})

describe('markPayout', () => {
  it('walks paid -> payout_pending -> paid_out and sells the stone', async () => {
    const { admin, stoneId, enqId } = await setup()
    await createOrderCore(admin, enqId, 100000)
    const svc = service()
    const { data: o } = await svc.from('orders').select('id').eq('stone_id', stoneId).single()
    expect(await markPayoutCore(admin, o!.id)).toHaveProperty('error') // awaiting_payment
    await svc.from('orders').update({ status: 'paid' }).eq('id', o!.id)
    expect(await markPayoutCore(admin, o!.id)).toEqual({ ok: true })
    expect(await stoneStatus(stoneId)).toBe('reserved')
    expect(await markPayoutCore(admin, o!.id)).toEqual({ ok: true })
    expect((await svc.from('orders').select('status').eq('id', o!.id).single()).data!.status).toBe('paid_out')
    expect(await stoneStatus(stoneId)).toBe('sold')
    expect(await markPayoutCore(admin, o!.id)).toHaveProperty('error')
  })
})

describe('releaseReservation', () => {
  it('is refused with an unfinished order, allowed without', async () => {
    const { admin, stoneId, enqId } = await setup()
    await createOrderCore(admin, enqId, 1000)
    expect(await releaseReservationCore(admin, stoneId)).toHaveProperty('error')
    expect(await stoneStatus(stoneId)).toBe('reserved')
    await service().from('orders').delete().eq('stone_id', stoneId)
    expect(await releaseReservationCore(admin, stoneId)).toEqual({ ok: true })
    expect(await stoneStatus(stoneId)).toBe('verified')
  })
})

describe('stone checks and replies', () => {
  it('verifies with a tier, rejects only with a note, and replies', async () => {
    const { admin, buyer, stoneId, enqId } = await setup('pending_check')
    expect(await verifyStoneCore(buyer, stoneId, 'collector', null, 1)).toHaveProperty('error')
    expect(await stoneStatus(stoneId)).toBe('pending_check')
    expect(await rejectStoneCore(admin, stoneId, '  ')).toHaveProperty('error')
    expect(await verifyStoneCore(admin, stoneId, 'gold', null, 1)).toHaveProperty('error')
    expect(await verifyStoneCore(admin, stoneId, 'collector', 'ok', 1)).toEqual({ ok: true })
    const { data } = await service().from('stones').select('status,tier,check_note').eq('id', stoneId).single()
    expect(data).toEqual({ status: 'verified', tier: 'collector', check_note: 'ok' })
    expect(await replyEnquiryCore(admin, enqId, 'Available.')).toEqual({ ok: true })
    const { data: e } = await service().from('enquiries').select('status,admin_reply').eq('id', enqId).single()
    expect(e).toEqual({ status: 'replied', admin_reply: 'Available.' })
    expect(await replyEnquiryCore(buyer, enqId, 'hack')).toHaveProperty('error')
  })
})

describe('cancelOrder', () => {
  it('removes an awaiting order, frees the stone and allows a new order', async () => {
    const { admin, stoneId, enqId } = await setup()
    await createOrderCore(admin, enqId, 1000)
    const svc = service()
    const { data: o } = await svc.from('orders').select('id').eq('stone_id', stoneId).single()
    expect(await cancelOrderCore(admin, o!.id)).toEqual({ ok: true })
    expect((await svc.from('orders').select('id').eq('stone_id', stoneId)).data).toEqual([])
    expect(await stoneStatus(stoneId)).toBe('verified')
    await svc.from('enquiries').update({ status: 'open' }).eq('id', enqId)
    expect(await createOrderCore(admin, enqId, 2000)).toEqual({ ok: true })
  })
  it('refuses a paid order and a non-admin', async () => {
    const { admin, buyer, stoneId, enqId } = await setup()
    await createOrderCore(admin, enqId, 1000)
    const svc = service()
    const { data: o } = await svc.from('orders').select('id').eq('stone_id', stoneId).single()
    expect(await cancelOrderCore(buyer, o!.id)).toHaveProperty('error')
    await svc.from('orders').update({ status: 'paid' }).eq('id', o!.id)
    expect(await cancelOrderCore(admin, o!.id)).toHaveProperty('error')
    expect((await svc.from('orders').select('id').eq('id', o!.id)).data).toHaveLength(1)
  })
})

describe('createPrivateSupplier', () => {
  it('refuses an email that already has an account', async () => {
    await asUser('seller')
    const { data } = await service().auth.admin.listUsers({ perPage: 1 })
    const email = data.users[0].email!
    expect(await createPrivateSupplierCore(service(), email, 'Dup', 'http://localhost:3000/set-password'))
      .toEqual({ error: 'An account with this email already exists' })
  })
})
