'use server'

import { revalidatePath } from 'next/cache'
import { requireRole } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'

export type PayMethod = 'upi' | 'card' | 'netbanking'

export async function payDemo(orderId: string, method: PayMethod): Promise<{ ref: string } | { error: string }> {
  await requireRole('buyer')
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('pay_demo', { order_id: orderId, method })
  if (error || typeof data !== 'string') {
    return { error: 'This order can no longer be paid. Check your dashboard for its status.' }
  }
  revalidatePath('/buyer')
  revalidatePath(`/pay/${orderId}`)
  return { ref: data }
}
