'use server'

import { revalidatePath } from 'next/cache'
import { requireRole } from '@/lib/auth'
import { isUuid } from '@/lib/format'
import { createClient } from '@/lib/supabase/server'

export type PayMethod = 'upi' | 'card' | 'netbanking'

export async function payDemo(orderId: string, method: PayMethod): Promise<{ ref: string } | { error: string }> {
  await requireRole('buyer')
  // A malformed order id or method can never be paid: say so, rather than the "try again" fault message.
  if (!isUuid(orderId) || !['upi', 'card', 'netbanking'].includes(method)) {
    return { error: 'This order can no longer be paid. Check your dashboard for its status.' }
  }
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('pay_demo', { order_id: orderId, method })
  // 'order not payable' is pay_demo's own refusal; any other error is a fault, and the order is left unpaid.
  if (error && error.message !== 'order not payable') {
    return { error: 'The payment did not go through and nothing was charged. Try again in a moment.' }
  }
  if (error || typeof data !== 'string') {
    return { error: 'This order can no longer be paid. Check your dashboard for its status.' }
  }
  revalidatePath('/buyer')
  revalidatePath(`/pay/${orderId}`)
  return { ref: data }
}
