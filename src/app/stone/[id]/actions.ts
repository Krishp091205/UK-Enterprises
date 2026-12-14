'use server'

import { revalidatePath } from 'next/cache'
import { requireRole } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'

type Result = { ok: true } | { error: string }

export async function sendEnquiry(stoneId: string, message: string): Promise<Result> {
  const profile = await requireRole('buyer')
  const text = (message ?? '').trim()
  if (text.length < 1 || text.length > 1000) return { error: 'Write a message of 1 to 1000 characters.' }
  const supabase = await createClient()
  // RLS: buyer_id must be the caller, status open, no admin reply.
  const { error } = await supabase.from('enquiries').insert({ stone_id: stoneId, buyer_id: profile.id, message: text })
  if (error) return { error: 'Your enquiry could not be sent. Please try again.' }
  revalidatePath('/buyer')
  return { ok: true }
}

export async function reserve(stoneId: string): Promise<Result> {
  await requireRole('buyer')
  const supabase = await createClient()
  const { error } = await supabase.rpc('reserve_stone', { stone: stoneId })
  if (error) {
    if (error.message.includes('reservation limit reached')) {
      return { error: 'You already hold 3 reservations. Complete or release one before reserving another.' }
    }
    if (error.message.includes('stone not available')) return { error: 'This stone is no longer available to reserve.' }
    return { error: 'The reservation could not be made. Please try again.' }
  }
  revalidatePath('/buyer')
  revalidatePath(`/stone/${stoneId}`)
  return { ok: true }
}
