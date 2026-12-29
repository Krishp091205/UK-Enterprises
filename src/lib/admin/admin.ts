import type { SupabaseClient } from '@supabase/supabase-js'
import { commission } from '../shared/format'
import { findUserIdByEmail } from '../accounts/collectors'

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

/** revision: the version of the listing the admin was shown. A seller's edit since then raises it (migration 0027),
 *  so an unseen change is never verified. */
export async function verifyStoneCore(db: SupabaseClient, id: string, tier: string, note: string | null, revision: number): Promise<Result> {
  if (tier !== 'open' && tier !== 'collector') return fail('Choose a tier.')
  const n = (note ?? '').trim()
  if (n.length > NOTE_LIMIT) return fail(`Note is too long (max ${NOTE_LIMIT} characters).`)
  const { data, error } = await db.from('stones')
    .update({ status: 'verified', tier, check_note: n || null }).eq('id', id).eq('status', 'pending_check').eq('revision', revision).select('id')
  if (error) return fail('Could not verify the stone.')
  return data?.length ? { ok: true } : fail('This stone was changed or already checked since you opened it. Reload the page and look again.')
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
  const { error } = await db.rpc('admin_create_order', {
    enquiry_id: enquiryId, amount: amountInr, commission: commission(amountInr),
  })
  if (!error) return { ok: true }
  const m = error.message
  if (/reserved by another buyer/.test(m)) return fail('This stone is reserved by another buyer.')
  if (/stone sold/.test(m)) return fail('This stone is already sold.')
  if (/unfinished order/.test(m) || error.code === '23505') return fail('This stone already has an unfinished order.')
  if (/enquiry closed/.test(m)) return fail('This enquiry is already closed.')
  if (/enquiry not found|not allowed/.test(m)) return fail('Enquiry not found.')
  if (/stone not available|stone not found/.test(m)) return fail('This stone is not available for sale.')
  return fail('Could not create the order.')
}

export async function cancelOrderCore(db: SupabaseClient, orderId: string): Promise<Result> {
  const { error } = await db.rpc('admin_cancel_order', { order_id: orderId })
  if (!error) return { ok: true }
  if (/not cancellable/.test(error.message)) return fail('Only orders awaiting payment can be cancelled.')
  if (/online payment/.test(error.message)) return fail('This order has an online payment. Confirm it, or refund it in Razorpay, before cancelling.')
  if (/open payment link/.test(error.message)) return fail('This order has an open online payment link. Try again in a moment.')
  if (/not found|not allowed/.test(error.message)) return fail('Order not found.')
  return fail('Could not cancel the order.')
}

export async function confirmPaymentCore(db: SupabaseClient, orderId: string, ref: string): Promise<Result> {
  const { error } = await db.rpc('admin_confirm_payment', { order_id: orderId, ref })
  if (!error) return { ok: true }
  if (/bad reference/.test(error.message)) return fail('Enter the payment reference, up to 100 characters.')
  if (/not payable/.test(error.message)) return fail('Only orders awaiting payment can be marked paid.')
  if (/not allowed/.test(error.message)) return fail('Order not found.')
  return fail('Could not mark the order paid.')
}

export async function releaseReservationCore(db: SupabaseClient, stoneId: string): Promise<Result> {
  const { error } = await db.rpc('admin_release_reservation', { stone: stoneId })
  if (!error) return { ok: true }
  if (/unfinished order/.test(error.message)) return fail('This stone has an unfinished order and cannot be released.')
  if (/not reserved/.test(error.message)) return fail('This stone is not reserved.')
  return fail('Could not release the reservation.')
}

/** The SQL function mirrors nextStatus for paid -> payout_pending -> paid_out (and sells the stone on the last step). */
export async function markPayoutCore(db: SupabaseClient, orderId: string): Promise<Result> {
  const { error } = await db.rpc('admin_mark_payout', { order_id: orderId })
  if (!error) return { ok: true }
  if (/not found|not allowed/.test(error.message)) return fail('Order not found.')
  if (/not payable out/.test(error.message)) return fail('Only paid orders can move to payout.')
  return fail('Could not update the order.')
}

/** Service-role only. Invites a private supplier and marks the profile as a private, approved seller. */
export async function createPrivateSupplierCore(
  svc: SupabaseClient, email: string, name: string, redirectTo: string,
): Promise<Result> {
  const e = (email ?? '').trim().toLowerCase()
  const n = (name ?? '').trim()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) || e.length > 200) return fail('Enter a valid email address.')
  if (!n || n.length > 200) return fail('Enter the supplier name.')
  try {
    if (await findUserIdByEmail(svc, e)) return fail('An account with this email already exists')
  } catch {
    return fail('Could not check this email. Try again in a moment.')
  }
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
