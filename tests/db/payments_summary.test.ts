import { describe, expect, it } from 'vitest'
import { asUser, service } from './helpers'

describe('payments_summary', () => {
  it('gives an admin the same totals as adding up every order', async () => {
    const { data: orders } = await service().from('orders').select('amount_inr,commission_inr,status').range(0, 9999)
    const want = { total_sales: 0, commission_earned: 0, pending_payments: 0, payouts_due: 0 }
    for (const o of orders ?? []) {
      if (o.status === 'awaiting_payment') { want.pending_payments += o.amount_inr; continue }
      want.total_sales += o.amount_inr
      want.commission_earned += o.commission_inr
      if (o.status === 'payout_pending') want.payouts_due += o.amount_inr - o.commission_inr
    }
    const { data, error } = await (await asUser('admin')).rpc('payments_summary').single()
    expect(error).toBeNull()
    expect(data).toEqual(want)
  })

  it('gives everyone else zeros, and anon nothing', async () => {
    const { data } = await (await asUser('open_buyer')).rpc('payments_summary').single()
    expect(data).toEqual({ total_sales: 0, commission_earned: 0, pending_payments: 0, payouts_due: 0 })
    const { error } = await (await asUser('anon')).rpc('payments_summary')
    expect(error).not.toBeNull()
  })
})
