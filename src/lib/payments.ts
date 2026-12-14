import type { OrderStatus } from './orders'

export type PaymentOrder = { amount_inr: number; commission_inr: number; status: OrderStatus }

export function paymentsSummary(orders: PaymentOrder[]) {
  let totalSales = 0
  let commissionEarned = 0
  let pendingPayments = 0
  let payoutsDue = 0
  for (const o of orders) {
    if (o.status === 'awaiting_payment') {
      pendingPayments += o.amount_inr
      continue
    }
    totalSales += o.amount_inr
    commissionEarned += o.commission_inr
    if (o.status === 'payout_pending') payoutsDue += o.amount_inr - o.commission_inr
  }
  return { totalSales, commissionEarned, pendingPayments, payoutsDue }
}
