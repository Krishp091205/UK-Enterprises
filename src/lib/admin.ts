import type { SupabaseClient } from '@supabase/supabase-js'
import { commission } from './format'
import { nextStatus, type OrderStatus } from './orders'

type Result = { ok: true } | { error: string }
const NOTE_LIMIT = 1000
const MAX_AMOUNT = 1e12
const fail = (error: string): { error: string } => ({ error })

/** Core admin operations. `db` is the signed-in admin's client: RLS is the gate, not these checks. */

export async function approveSellerCore(db: SupabaseClient, id: string, approve = true): Promise<Result> {
  const { data, error } = await db.from('profiles').update({ status: approve ? 'approved' : 'rejected' })
    .eq('id', id).eq('role', 'seller').eq('status', 'pending').select('id')
  if (error) return fail('Could not update the seller.')
  return data?.length ? { ok: true } : fail('This seller is not pending.')
}

export async function verifyStoneCore(db: SupabaseClient, id: string, tier: string, note: string | null): Promise<Result> {
  if (tier !== 'open' && tier !== 'collector') return fail('Choose a tier.')
  const n = (note ?? '').trim()
  if (n.length > NOTE_LIMIT) return fail(`Note is too long (max ${NOTE_LIMIT} characters).`)
  const { data, error } = await db.from('stones')
    .update({ status: 'verified', tier, check_note: n || null }).eq('id', id).eq('status', 'pending_check').select('id')
  if (error) return fail('Could not verify the stone.')
  return data?.length ? { ok: true } : fail('This stone is not waiting for a check.')
}

export async function rejectStoneCore(db: SupabaseClient, id: string, note: string): Promise<Result> {
  const n = (note ?? '').trim()
  if (!n) return fail('A note is required when rejecting a stone.')
  if (n.length > NOTE_LIMIT) return fail(`Note is too long (max ${NOTE_LIMIT} characters).`)
  const { data, error } = await db.from('stones')
    .update({ status: 'rejected', check_note: n }).eq('id', id).eq('status', 'pending_check').select('id')
  if (error) return fail('Could not reject the stone.')
  return data?.length ? { ok: true } : fail('This stone is not waiting for a check.')
}

export async function replyEnquiryCore(db: SupabaseClient, id: string, text: string): Promise<Result> {
  const t = (text ?? '').trim()
  if (!t) return fail('Write a reply.')
  if (t.length > NOTE_LIMIT) return fail(`Reply is too long (max ${NOTE_LIMIT} characters).`)
  const { data, error } = await db.from('enquiries')
    .update({ admin_reply: t, status: 'replied' }).eq('id', id).in('status', ['open', 'replied']).select('id')
  if (error) return fail('Could not send the reply.')
  return data?.length ? { ok: true } : fail('This enquiry is closed or not found.')
}

export async function createOrderCore(db: SupabaseClient, enquiryId: string, amountInr: number): Promise<Result> {
  if (!Number.isInteger(amountInr) || amountInr < 1 || amountInr > MAX_AMOUNT) {
    return fail('Enter a whole-rupee amount between 1 and 1,000,000,000,000.')
  }
  const { data: enq } = await db.from('enquiries').select('id,stone_id,buyer_id,status').eq('id', enquiryId).maybeSingle()
  if (!enq) return fail('Enquiry not found.')
  if (enq.status === 'closed') return fail('This enquiry is already closed.')
  const { data: stone } = await db.from('stones').select('id,status').eq('id', enq.stone_id).maybeSingle()
  if (!stone) return fail('Stone not found.')
  if (stone.status === 'sold') return fail('This stone is already sold.')
  if (stone.status !== 'verified' && stone.status !== 'reserved') return fail('This stone is not available for sale.')
  const { data: open } = await db.from('orders').select('id').eq('stone_id', stone.id).neq('status', 'paid_out').limit(1)
  if (open?.length) return fail('This stone already has an unfinished order.')

  const { error } = await db.from('orders').insert({
    stone_id: stone.id, buyer_id: enq.buyer_id, amount_inr: amountInr,
    commission_inr: commission(amountInr), status: 'awaiting_payment',
  })
  if (error) return fail(error.code === '23505' ? 'This stone already has an unfinished order.' : 'Could not create the order.')
  if (stone.status === 'verified') await db.from('stones').update({ status: 'reserved' }).eq('id', stone.id)
  await db.from('enquiries').update({ status: 'closed' }).eq('id', enquiryId)
  return { ok: true }
}

export async function releaseReservationCore(db: SupabaseClient, stoneId: string): Promise<Result> {
  const { data: open } = await db.from('orders').select('id').eq('stone_id', stoneId).neq('status', 'paid_out').limit(1)
  if (open?.length) return fail('This stone has an unfinished order and cannot be released.')
  const { data, error } = await db.from('stones').update({ status: 'verified' }).eq('id', stoneId).eq('status', 'reserved').select('id')
  if (error) return fail('Could not release the reservation.')
  return data?.length ? { ok: true } : fail('This stone is not reserved.')
}

export async function markPayoutCore(db: SupabaseClient, orderId: string): Promise<Result> {
  const { data: order } = await db.from('orders').select('id,stone_id,status').eq('id', orderId).maybeSingle()
  if (!order) return fail('Order not found.')
  const from = order.status as OrderStatus
  if (from !== 'paid' && from !== 'payout_pending') return fail('Only paid orders can move to payout.')
  const to = nextStatus(from)!
  const { data, error } = await db.from('orders').update({ status: to }).eq('id', orderId).eq('status', from).select('id')
  if (error) return fail('Could not update the order.')
  if (!data?.length) return fail('The order changed. Refresh and try again.')
  if (to === 'paid_out') {
    const { error: se } = await db.from('stones').update({ status: 'sold' }).eq('id', order.stone_id)
    if (se) return fail('Order marked paid out, but the stone could not be set to sold.')
  }
  return { ok: true }
}

/** Service-role only. Invites a private supplier and marks the profile as a private, approved seller. */
export async function createPrivateSupplierCore(
  svc: SupabaseClient, email: string, name: string, redirectTo: string,
): Promise<Result> {
  const e = (email ?? '').trim().toLowerCase()
  const n = (name ?? '').trim()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) || e.length > 200) return fail('Enter a valid email address.')
  if (!n || n.length > 200) return fail('Enter the supplier name.')
  const { data, error } = await svc.auth.admin.inviteUserByEmail(e, {
    data: { role: 'seller', full_name: n }, redirectTo,
  })
  if (error || !data.user) {
    return fail(/already|registered|exists/i.test(error?.message ?? '')
      ? 'An account with this email already exists.' : (error?.message ?? 'Could not send the invite.'))
  }
  const { data: upd, error: pe } = await svc.from('profiles')
    .update({ seller_kind: 'private', status: 'approved' }).eq('id', data.user.id).eq('role', 'seller').select('id')
  if (pe || !upd?.length) return fail('Invite sent, but the supplier profile could not be set up.')
  return { ok: true }
}
