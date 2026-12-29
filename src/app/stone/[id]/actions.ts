'use server'

import { revalidatePath } from 'next/cache'
import { requireRole } from '@/lib/accounts/auth'
import { createClient } from '@/lib/supabase/server'
import { releaseExpiredReservations } from '@/lib/orders/reservations'
import { isUuid } from '@/lib/shared/format'
import { saveStoneCore } from '@/lib/stones/savedStones'

type Result = { ok: true } | { error: string }

export async function sendEnquiry(stoneId: string, message: string): Promise<Result> {
  const profile = await requireRole('buyer')
  if (!isUuid(stoneId)) return { error: 'Invalid request.' }
  // Actions can be called with any value, not only what the form sends.
  const text = typeof message === 'string' ? message.trim() : ''
  if (text.length < 1 || text.length > 1000) return { error: 'Write a message of 1 to 1000 characters.' }
  const supabase = await createClient()
  // RLS: buyer_id must be the caller, status open, no admin reply.
  const { error } = await supabase.from('enquiries').insert({ stone_id: stoneId, buyer_id: profile.id, message: text })
  // 23505: the database allows one open enquiry per stone and buyer (migration 0016).
  if (error?.code === '23505') return { error: 'You already asked about this stone. We will reply in your account, and you can write again after that.' }
  // Migration 0017: at most 20 enquiries a buyer per hour.
  if (error?.message.includes('enquiry rate limit reached')) return { error: 'You have sent a lot of enquiries in the last hour. Please wait a while before sending more.' }
  if (error) return { error: 'Your enquiry could not be sent. Please try again.' }
  revalidatePath('/buyer')
  return { ok: true }
}

export async function reserve(stoneId: string): Promise<Result> {
  await requireRole('buyer')
  if (!isUuid(stoneId)) return { error: 'Invalid request.' }
  // force: a hold that ran out in the last minute must not block this buyer or count toward their 3
  await releaseExpiredReservations({ force: true })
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

/** Saves (save = true) or unsaves a stone in the buyer's own saved list. */
export async function saveStone(stoneId: string, save: boolean): Promise<Result> {
  const profile = await requireRole('buyer')
  if (!isUuid(stoneId) || typeof save !== 'boolean') return { error: 'Invalid request.' }
  const r = await saveStoneCore(await createClient(), profile.id, stoneId, save)
  if ('ok' in r) {
    revalidatePath('/buyer')
    revalidatePath(`/stone/${stoneId}`)
  }
  return r
}
