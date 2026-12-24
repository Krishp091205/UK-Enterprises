import { handleWebhookCore } from '@/lib/payments/online'
import { razorpayConfig } from '@/lib/payments/razorpay'
import { createAdminClient } from '@/lib/supabase/admin'

// Razorpay's webhook for online payments. Answers 404 while online payments are switched off (the default).
// It only records a signed payment; an admin still marks the order paid under Admin -> Payments.
export async function POST(request: Request) {
  const cfg = razorpayConfig()
  if (!cfg) return new Response(null, { status: 404 })
  const length = Number(request.headers.get('content-length') ?? 0)
  if (length > 64_000) return new Response(null, { status: 413 })
  const rawBody = await request.text()
  if (rawBody.length > 64_000) return new Response(null, { status: 413 })
  const status = await handleWebhookCore({
    svc: createAdminClient, cfg, rawBody, signature: request.headers.get('x-razorpay-signature'),
  })
  return new Response(null, { status })
}
