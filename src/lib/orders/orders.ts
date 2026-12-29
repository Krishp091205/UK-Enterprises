export type OrderStatus = 'awaiting_payment' | 'paid' | 'payout_pending' | 'paid_out'

export const ORDER_FLOW: readonly OrderStatus[] = ['awaiting_payment', 'paid', 'payout_pending', 'paid_out']

export function nextStatus(s: OrderStatus): OrderStatus | null {
  const i = ORDER_FLOW.indexOf(s)
  return i >= 0 && i < ORDER_FLOW.length - 1 ? ORDER_FLOW[i + 1] : null
}

export const ORDER_LABEL: Record<OrderStatus, string> = {
  awaiting_payment: 'Awaiting payment',
  paid: 'Paid',
  payout_pending: 'Paid, seller payout pending',
  paid_out: 'Completed',
}
