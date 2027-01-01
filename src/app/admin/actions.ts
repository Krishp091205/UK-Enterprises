'use server'

import { revalidatePath } from 'next/cache'
import { requireRole } from '@/lib/accounts/auth'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { siteUrl } from '@/lib/accounts/collectors'
import { closeLinksBeforeCancel } from '@/lib/payments/online'
import { razorpayConfig } from '@/lib/payments/razorpay'
import {
  approveSellerCore, cancelOrderCore, confirmPaymentCore, createOrderCore, createPrivateSupplierCore, markPayoutCore,
  rejectStoneCore, releaseReservationCore, replyEnquiryCore, verifyStoneCore,
} from '@/lib/admin/admin'

type Result = { ok: true } | { error: string }
const bad = { error: 'Invalid request.' } as const
const isId = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v)

async function run(paths: string[], fn: (db: Awaited<ReturnType<typeof createClient>>) => Promise<Result>): Promise<Result> {
  await requireRole('admin')
  const r = await fn(await createClient())
  // Only revalidate when the action changed something. A refused action (e.g. verifying a listing that changed
  // since the page was opened) left the data as it was; revalidating would remount the control and wipe its
  // "this changed, reload" message before the admin could read it.
  if ('ok' in r) for (const p of paths) revalidatePath(p)
  return r
}

export async function approveSeller(id: string, approve: boolean = true): Promise<Result> {
  await requireRole('admin')
  if (!isId(id)) return bad
  return run(['/admin/users'], (db) => approveSellerCore(db, id, approve !== false))
}

export async function createPrivateSupplier(email: string, name: string): Promise<Result> {
  await requireRole('admin')
  if (typeof email !== 'string' || typeof name !== 'string') return bad
  const r = await createPrivateSupplierCore(createAdminClient(), email, name, `${siteUrl()}/set-password`)
  revalidatePath('/admin/users')
  return r
}

export async function verifyStone(id: string, tier: string, note: string, revision: number): Promise<Result> {
  await requireRole('admin')
  if (!isId(id) || typeof tier !== 'string' || !Number.isInteger(revision)) return bad
  return run(['/admin/checks', '/catalogue'], (db) => verifyStoneCore(db, id, tier, typeof note === 'string' ? note : null, revision))
}

export async function rejectStone(id: string, note: string): Promise<Result> {
  await requireRole('admin')
  if (!isId(id) || typeof note !== 'string') return bad
  return run(['/admin/checks'], (db) => rejectStoneCore(db, id, note))
}

export async function replyEnquiry(id: string, text: string): Promise<Result> {
  await requireRole('admin')
  if (!isId(id) || typeof text !== 'string') return bad
  return run(['/admin/enquiries', '/buyer'], (db) => replyEnquiryCore(db, id, text))
}

export async function createOrder(enquiryId: string, amountInr: number): Promise<Result> {
  await requireRole('admin')
  if (!isId(enquiryId) || typeof amountInr !== 'number') return bad
  return run(['/admin/enquiries', '/admin/payments', '/buyer', '/catalogue'], (db) => createOrderCore(db, enquiryId, amountInr))
}

export async function releaseReservation(stoneId: string): Promise<Result> {
  await requireRole('admin')
  if (!isId(stoneId)) return bad
  return run(['/admin/enquiries', '/catalogue', '/buyer'], (db) => releaseReservationCore(db, stoneId))
}

export async function markPayout(orderId: string): Promise<Result> {
  await requireRole('admin')
  if (!isId(orderId)) return bad
  return run(['/admin/payments', '/seller', '/buyer', '/catalogue'], (db) => markPayoutCore(db, orderId))
}

export async function cancelOrder(orderId: string): Promise<Result> {
  await requireRole('admin')
  if (!isId(orderId)) return bad
  // Open online payment links are cancelled on Razorpay first, so nobody can pay a cancelled order.
  const blocked = await closeLinksBeforeCancel({ svc: createAdminClient(), cfg: razorpayConfig(), orderId })
  if (blocked) return { error: blocked }
  return run(['/admin/payments', '/admin/enquiries', '/buyer', '/catalogue'], (db) => cancelOrderCore(db, orderId))
}

export async function confirmPayment(orderId: string, ref: string): Promise<Result> {
  await requireRole('admin')
  if (!isId(orderId) || typeof ref !== 'string') return bad
  return run(['/admin/payments', '/buyer'], (db) => confirmPaymentCore(db, orderId, ref))
}
