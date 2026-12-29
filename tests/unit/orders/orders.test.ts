import { describe, expect, it } from 'vitest'
import { nextStatus } from '@/lib/orders/orders'

describe('nextStatus', () => {
  it('walks the order flow', () => {
    expect(nextStatus('awaiting_payment')).toBe('paid')
    expect(nextStatus('paid')).toBe('payout_pending')
    expect(nextStatus('payout_pending')).toBe('paid_out')
    expect(nextStatus('paid_out')).toBeNull()
  })
})
