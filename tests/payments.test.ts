import { describe, expect, it } from 'vitest'
import { paymentsSummary } from '@/lib/payments'
import { commission } from '@/lib/format'

const o = (amount_inr: number, status: 'awaiting_payment' | 'paid' | 'payout_pending' | 'paid_out') =>
  ({ amount_inr, commission_inr: commission(amount_inr), status })

describe('paymentsSummary', () => {
  const orders = [o(100000, 'awaiting_payment'), o(200000, 'paid'), o(300000, 'payout_pending'), o(400000, 'paid_out')]
  it('sums the four tiles', () => {
    expect(paymentsSummary(orders)).toEqual({
      totalSales: 900000, commissionEarned: 45000, pendingPayments: 100000, payoutsDue: 285000,
    })
  })
  it('is all zero with no orders', () => {
    expect(paymentsSummary([])).toEqual({ totalSales: 0, commissionEarned: 0, pendingPayments: 0, payoutsDue: 0 })
  })
})
