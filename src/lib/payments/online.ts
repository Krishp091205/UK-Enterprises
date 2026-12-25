import type { SupabaseClient } from '@supabase/supabase-js'
import { closePaymentLink, createPaymentLink, isProviderUrl, parseWebhook, verifyWebhookSignature, type RazorpayConfig } from './razorpay'

type Result = { url: string } | { error: string }

const OFF = 'Online payment is not available. Pay UK Enterprises directly as agreed.'
const NOT_PAYABLE = 'This order can no longer be paid. Check your dashboard for its status.'
const ALREADY = 'Your online payment has arrived. UK Enterprises will confirm it and mark this order paid.'
const FAULT = 'Online payment could not start and nothing was charged. Try again in a moment.'

/**
 * Starts (or reuses) a hosted payment link for the buyer's own order.
 * db: the buyer's own client (row security decides what they can read); svc: the service-role client, which
 * alone writes online_payments.
 */
export async function startOnlinePaymentCore(args: {
  db: SupabaseClient
  svc: SupabaseClient
  cfg: RazorpayConfig | null
  buyerId: string
  orderId: string
  siteUrl: string
  fetchImpl?: typeof fetch
  now?: Date
}): Promise<Result> {
  const { db, svc, cfg, buyerId, orderId } = args
  const now = args.now ?? new Date()
  if (!cfg || !/^https?:\/\/[^/]/.test(args.siteUrl)) return { error: OFF }
  const { data: settings } = await db.from('payment_settings').select('*').maybeSingle()
  if ((settings as { online_checkout?: unknown } | null)?.online_checkout !== true) return { error: OFF }

  const { data: order, error: oe } = await db
    .from('buyer_orders').select('id,amount_inr,status').eq('id', orderId).maybeSingle()
  if (oe) return { error: FAULT }
  if (!order || order.status !== 'awaiting_payment' || !(Number(order.amount_inr) > 0)) return { error: NOT_PAYABLE }

  const { data: rows, error: re } = await svc
    .from('online_payments').select('id,link_id,link_url,amount_inr,status,expires_at').eq('order_id', orderId)
  if (re) return { error: FAULT }
  const list = (rows ?? []) as { id: string; link_id: string; link_url: string; amount_inr: number; status: string; expires_at: string }[]
  if (list.some((r) => ['paid', 'amount_mismatch', 'duplicate'].includes(r.status))) return { error: ALREADY }

  // Reuse an open link with the same amount and at least 15 minutes left; close any others first.
  const soon = now.getTime() + 15 * 60_000
  const open = list.find((r) => r.status === 'created')
  if (open && Number(open.amount_inr) === Number(order.amount_inr) && Date.parse(open.expires_at) > soon && isProviderUrl(open.link_url)) {
    return { url: open.link_url }
  }
  if (open) {
    // Cancel the old link on Razorpay first, or the buyer could pay both links (25 Dec break-and-recheck).
    const closed = await closePaymentLink(cfg, open.link_id, args.fetchImpl)
    if (closed === 'paid') return { error: ALREADY }
    if (closed !== 'closed') return { error: FAULT }
    const { error } = await svc.from('online_payments').update({ status: 'cancelled' }).eq('id', open.id).eq('status', 'created')
    if (error) return { error: FAULT }
  }

  let link
  try {
    link = await createPaymentLink(
      cfg,
      { orderId, amountInr: Number(order.amount_inr), callbackUrl: `${args.siteUrl.replace(/\/$/, '')}/pay/${orderId}` },
      args.fetchImpl,
      now,
    )
  } catch {
    return { error: FAULT }
  }
  const { error: ie } = await svc.from('online_payments').insert({
    order_id: orderId, buyer_id: buyerId, link_id: link.id, link_url: link.url,
    amount_inr: Number(order.amount_inr), expires_at: link.expiresAt.toISOString(),
  })
  if (ie) {
    // Two tabs at once: the other tab's link won the one-open-link rule; send the buyer to that one.
    if (ie.code === '23505') {
      const { data: other } = await svc.from('online_payments').select('link_url').eq('order_id', orderId).eq('status', 'created').maybeSingle()
      if (other && isProviderUrl(other.link_url)) return { url: other.link_url }
    }
    return { error: FAULT }
  }
  return { url: link.url }
}

/** The webhook: a signed event from the provider. Returns the HTTP status to answer with. */
export async function handleWebhookCore(args: {
  svc: () => SupabaseClient
  cfg: RazorpayConfig | null
  rawBody: string
  signature: string | null
}): Promise<number> {
  if (!args.cfg) return 404 // switched off: nothing here
  if (!verifyWebhookSignature(args.rawBody, args.signature, args.cfg.webhookSecret)) return 401
  const e = parseWebhook(args.rawBody)
  if (e.kind === 'ignored') return 200
  const svc = args.svc()
  if (e.kind === 'paid') {
    const { error } = await svc.rpc('record_online_payment', {
      p_link_id: e.linkId, p_payment_id: e.paymentId, p_amount_paise: e.amountPaise, p_currency: e.currency,
    })
    if (!error) return 200
    // A link this site never made: answer 200 so the provider stops resending it; anything else is retried.
    return /unknown payment link|bad payment id/.test(error.message) ? 200 : 500
  }
  const { error } = await svc.rpc('close_online_payment', { p_link_id: e.linkId, p_status: e.status })
  return error ? 500 : 200
}

/**
 * Before an admin cancels an order: cancels its open payment links on Razorpay so nobody can pay a cancelled
 * order. Returns an error message to show, or null when the order may be cancelled. The database refuses the
 * cancel itself while a link is open or a payment has arrived (migration 0026).
 */
export async function closeLinksBeforeCancel(args: {
  svc: SupabaseClient
  cfg: RazorpayConfig | null
  orderId: string
  fetchImpl?: typeof fetch
  now?: Date
}): Promise<string | null> {
  const now = (args.now ?? new Date()).getTime()
  const { data, error } = await args.svc.from('online_payments').select('id,link_id,status,expires_at').eq('order_id', args.orderId)
  if (error) return 'Could not cancel the order.'
  const rows = (data ?? []) as { id: string; link_id: string; status: string; expires_at: string }[]
  if (rows.some((r) => ['paid', 'amount_mismatch', 'duplicate'].includes(r.status))) {
    return 'This order has an online payment. Confirm it, or refund it in Razorpay, before cancelling.'
  }
  for (const r of rows.filter((x) => x.status === 'created' && Date.parse(x.expires_at) > now)) {
    if (!args.cfg) return 'This order has an open online payment link. It can be cancelled once the link runs out.'
    const closed = await closePaymentLink(args.cfg, r.link_id, args.fetchImpl)
    if (closed === 'paid') return 'This order has just been paid online. Check Admin, Payments before cancelling.'
    if (closed !== 'closed') return 'Could not close the online payment link. Try again in a moment.'
    const { error: ue } = await args.svc.from('online_payments').update({ status: 'cancelled' }).eq('id', r.id).eq('status', 'created')
    if (ue) return 'Could not cancel the order.'
  }
  return null
}
