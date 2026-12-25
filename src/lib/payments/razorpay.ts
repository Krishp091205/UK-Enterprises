import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto'

// Razorpay payment links: the buyer pays on Razorpay's own hosted page (UPI, card, netbanking), so no card
// details and no outside script ever touch this site. Switched off unless ONLINE_PAYMENTS=on and all three
// keys are set on the server; the database switch payment_settings.online_checkout must also be on.

export type RazorpayConfig = { keyId: string; keySecret: string; webhookSecret: string }

type Env = Record<string, string | undefined>

/** The provider settings, or null while online payments are switched off (the default). */
export function razorpayConfig(env: Env = process.env): RazorpayConfig | null {
  if (env.ONLINE_PAYMENTS !== 'on') return null
  const keyId = env.RAZORPAY_KEY_ID?.trim() ?? ''
  const keySecret = env.RAZORPAY_KEY_SECRET?.trim() ?? ''
  const webhookSecret = env.RAZORPAY_WEBHOOK_SECRET?.trim() ?? ''
  if (!/^rzp_(test|live)_[A-Za-z0-9]+$/.test(keyId) || !keySecret || !webhookSecret) return null
  return { keyId, keySecret, webhookSecret }
}

const API = 'https://api.razorpay.com/v1/payment_links'
const LINK_HOURS = 24

export type PaymentLink = { id: string; url: string; expiresAt: Date }

/** A link is only ever sent to the buyer if it points at Razorpay's own https pages. */
export function isProviderUrl(url: string): boolean {
  try {
    const u = new URL(url)
    return u.protocol === 'https:' && !u.username && !u.password && !u.port &&
      (u.hostname === 'rzp.io' || u.hostname === 'razorpay.com' || u.hostname.endsWith('.razorpay.com'))
  } catch {
    return false
  }
}

/** Creates a hosted payment link for a whole-rupee amount. Throws on any refusal or fault. */
export async function createPaymentLink(
  cfg: RazorpayConfig,
  input: { orderId: string; amountInr: number; callbackUrl: string },
  fetchImpl: typeof fetch = fetch,
  now: Date = new Date(),
): Promise<PaymentLink> {
  if (!Number.isSafeInteger(input.amountInr) || input.amountInr <= 0) throw new Error('bad amount')
  const expiresAt = new Date(now.getTime() + LINK_HOURS * 3600_000)
  const res = await fetchImpl(API, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${cfg.keyId}:${cfg.keySecret}`).toString('base64')}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: input.amountInr * 100, // paise
      currency: 'INR',
      accept_partial: false,
      reference_id: `uke-${randomUUID().replace(/-/g, '').slice(0, 24)}`, // unique per link, at most 40 characters
      description: `UK Enterprises order ${input.orderId.slice(0, 8).toUpperCase()}`,
      expire_by: Math.floor(expiresAt.getTime() / 1000),
      reminder_enable: false,
      notes: { order_id: input.orderId },
      callback_url: input.callbackUrl,
      callback_method: 'get',
    }),
    signal: AbortSignal.timeout(10_000),
  })
  if (!res.ok) throw new Error(`payment link refused (${res.status})`)
  const body = (await res.json()) as { id?: unknown; short_url?: unknown }
  if (typeof body.id !== 'string' || typeof body.short_url !== 'string' || !isProviderUrl(body.short_url)) {
    throw new Error('payment link reply not understood')
  }
  return { id: body.id, url: body.short_url, expiresAt }
}

export type CloseResult = 'closed' | 'paid' | 'fault'

/**
 * Cancels a payment link on Razorpay so it can no longer be paid. When Razorpay refuses (the link was already
 * paid, expired or cancelled), it reads the link back to say which. Never throws.
 */
export async function closePaymentLink(cfg: RazorpayConfig, linkId: string, fetchImpl: typeof fetch = fetch): Promise<CloseResult> {
  if (!/^plink_[A-Za-z0-9]+$/.test(linkId)) return 'fault'
  const auth = { Authorization: `Basic ${Buffer.from(`${cfg.keyId}:${cfg.keySecret}`).toString('base64')}` }
  try {
    const res = await fetchImpl(`${API}/${linkId}/cancel`, { method: 'POST', headers: auth, signal: AbortSignal.timeout(10_000) })
    if (res.ok) return 'closed'
    const back = await fetchImpl(`${API}/${linkId}`, { method: 'GET', headers: auth, signal: AbortSignal.timeout(10_000) })
    if (!back.ok) return 'fault'
    const { status } = (await back.json()) as { status?: unknown }
    if (status === 'paid') return 'paid'
    if (status === 'expired' || status === 'cancelled') return 'closed'
    return 'fault'
  } catch {
    return 'fault'
  }
}

function sameHex(expected: string, given: string | null): boolean {
  if (!given || !/^[0-9a-f]+$/i.test(given)) return false
  const a = Buffer.from(expected, 'hex')
  const b = Buffer.from(given.toLowerCase(), 'hex')
  return a.length === b.length && timingSafeEqual(a, b)
}

/** Razorpay signs each webhook body with the webhook secret (HMAC-SHA256, hex, X-Razorpay-Signature header). */
export function verifyWebhookSignature(rawBody: string, signature: string | null, secret: string): boolean {
  return sameHex(createHmac('sha256', secret).update(rawBody).digest('hex'), signature)
}

export type WebhookEvent =
  | { kind: 'paid'; linkId: string; paymentId: string; amountPaise: number; currency: string }
  | { kind: 'closed'; linkId: string; status: 'expired' | 'cancelled' }
  | { kind: 'ignored' }

/** Reads the webhook events this site uses. Anything else is ignored (and answered 200 so it is not resent). */
export function parseWebhook(rawBody: string): WebhookEvent {
  let e: {
    event?: unknown
    payload?: {
      payment_link?: { entity?: { id?: unknown } }
      payment?: { entity?: { id?: unknown; amount?: unknown; currency?: unknown; status?: unknown } }
    }
  }
  try {
    e = JSON.parse(rawBody)
  } catch {
    return { kind: 'ignored' }
  }
  const linkId = e?.payload?.payment_link?.entity?.id
  if (typeof linkId !== 'string') return { kind: 'ignored' }
  if (e.event === 'payment_link.paid') {
    const p = e.payload?.payment?.entity
    if (typeof p?.id !== 'string' || typeof p.amount !== 'number' || !Number.isSafeInteger(p.amount) || typeof p.currency !== 'string') {
      return { kind: 'ignored' }
    }
    if (p.status !== 'captured') return { kind: 'ignored' }
    return { kind: 'paid', linkId, paymentId: p.id, amountPaise: p.amount, currency: p.currency }
  }
  if (e.event === 'payment_link.expired') return { kind: 'closed', linkId, status: 'expired' }
  if (e.event === 'payment_link.cancelled') return { kind: 'closed', linkId, status: 'cancelled' }
  return { kind: 'ignored' }
}
