import { describe, expect, it, vi } from 'vitest'
import { startOnlinePaymentCore } from '@/lib/payments/online'
import { memoryDb, type Row } from '../../support/memoryDb'

// Added 29 Dec after the break-and-recheck: two things happening at the same moment.
const OID = '11111111-1111-4111-8111-111111111111'
const cfg = { keyId: 'rzp_test_1', keySecret: 's', webhookSecret: 'w' }
const buyerDb = () => memoryDb({ payment_settings: [{ online_checkout: true }], buyer_orders: [{ id: OID, amount_inr: 500, status: 'awaiting_payment' }] }).db
const start = (svc: never, fetchImpl: typeof fetch) => startOnlinePaymentCore({ db: buyerDb(), svc, cfg, buyerId: 'me', orderId: OID, siteUrl: 'https://uke.test', fetchImpl })
const newLink = () => Response.json({ id: 'plink_new', short_url: 'https://rzp.io/i/new' })

describe('starting an online payment while something else happens', () => {
  it('keeps a payment that arrived while the old link was being closed', async () => {
    const old: Row = { id: 'r1', order_id: OID, link_id: 'plink_old', link_url: 'https://rzp.io/i/old', amount_inr: 400, status: 'created', expires_at: '2099-01-01' }
    const svc = memoryDb({ online_payments: [old] })
    await start(svc.db, async (url) => {
      if (String(url).endsWith('/cancel')) old.status = 'paid' // the webhook lands during the call
      return String(url).endsWith('/cancel') ? Response.json({}) : newLink()
    })
    expect(svc.tables.online_payments[0].status).toBe('paid')
  })
  it("never sends the buyer to another tab's link that is not on Razorpay", async () => {
    let reads = 0
    const svc = memoryDb({ online_payments: [] }, { errors: { 'online_payments.insert': { message: 'duplicate key', code: '23505' } } })
    const table = svc.db as { from: (t: string) => { select: () => unknown } }
    const from = table.from
    table.from = (t) => {
      if (reads++ === 2) svc.tables.online_payments = [{ order_id: OID, status: 'created', link_url: 'https://evil.test/pay' }]
      return from(t)
    }
    expect(await start(svc.db, vi.fn(async () => newLink()))).toEqual({ error: expect.stringMatching(/could not start/) })
    expect(reads).toBe(3)
  })
})
