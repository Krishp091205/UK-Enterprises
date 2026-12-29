import Link from 'next/link'
import { notFound } from 'next/navigation'
import { DemoBanner } from '@/components/layout/DemoBanner'
import { requireRole } from '@/lib/accounts/auth'
import { formatINR, isUuid } from '@/lib/shared/format'
import { ORDER_LABEL, type OrderStatus } from '@/lib/orders/orders'
import { razorpayConfig } from '@/lib/payments/razorpay'
import { createClient } from '@/lib/supabase/server'
import { CheckoutForm } from './CheckoutForm'
import { OnlineCheckout } from './OnlineCheckout'

export const metadata = { title: 'Payment' }

export const instant = false

export default async function PayPage({ params }: PageProps<'/pay/[orderId]'>) {
  const { orderId } = await params
  await requireRole('buyer')
  if (!isUuid(orderId)) notFound()
  const supabase = await createClient()
  const { data: order, error } = await supabase
    .from('buyer_orders').select('id,stone_id,amount_inr,status,payment_ref').eq('id', orderId).maybeSingle()
  if (error && error.code !== '22P02') throw new Error('Could not load order')
  if (!order) notFound()
  const [{ data: stone }, { data: settings }, { data: online }] = await Promise.all([
    supabase.from('listed_stones').select('title,carat').eq('id', order.stone_id).maybeSingle(),
    // '*' so the page still loads on a database without migration 0025 (online_checkout then reads as off)
    supabase.from('payment_settings').select('*').maybeSingle(),
    supabase.from('online_payments').select('status,provider_payment_id').eq('order_id', order.id).in('status', ['paid', 'amount_mismatch']).limit(1).maybeSingle(),
  ])
  const demoCheckout = settings?.demo_checkout === true // off unless switched on; a failed read keeps it off
  // Online payments need both switches: the database setting and the provider keys on the server. Both are off.
  const onlineCheckout = settings?.online_checkout === true && razorpayConfig() !== null
  const paidOnline = online?.status === 'paid'
  const title = stone?.title ?? 'Your stone'
  const awaiting = order.status === 'awaiting_payment'

  return (
    <div className="mx-auto w-full max-w-5xl px-6 py-14">
      <Link href="/buyer" className="text-sm text-stone hover:text-gold-bright">Back to your dashboard</Link>
      <div className="mt-6 grid gap-10 lg:grid-cols-[1fr_1.1fr]">
        <section className="self-start border border-line p-8">
          <p className="text-sm text-stone">Your order</p>
          <h1 className="mt-2 font-display text-4xl font-semibold leading-tight">{title}</h1>
          {stone && <p className="mt-1 text-stone">{stone.carat} ct</p>}
          <div className="mt-8 border-t border-line pt-6">
            <p className="text-sm text-stone">Amount due</p>
            <p className="font-display text-6xl text-gold-bright">{formatINR(order.amount_inr)}</p>
          </div>
        </section>
        <div className="flex flex-col gap-5">
          {awaiting && demoCheckout && <DemoBanner />}
          {awaiting && demoCheckout ? (
            <CheckoutForm orderId={order.id} amount={order.amount_inr} />
          ) : awaiting && paidOnline ? (
            <div className="border border-emerald/60 bg-vault p-8">
              <p className="font-display text-3xl font-semibold text-emerald">Online payment received</p>
              <p className="mt-3 leading-relaxed text-stone">UK Enterprises is confirming your payment and will mark this order paid. It then shows here and on your dashboard.</p>
              {online?.provider_payment_id && (
                <>
                  <p className="mt-6 text-sm text-stone">Payment reference</p>
                  <p className="font-display text-2xl tracking-wider text-gold-bright">{online.provider_payment_id}</p>
                </>
              )}
              <Link href="/buyer" className="mt-8 inline-block text-gold hover:text-gold-bright">Back to your dashboard</Link>
            </div>
          ) : awaiting && onlineCheckout ? (
            <OnlineCheckout orderId={order.id} amount={order.amount_inr} />
          ) : awaiting ? (
            <div className="border border-line bg-vault p-8">
              <p className="font-display text-3xl font-semibold">Pay UK Enterprises directly</p>
              <p className="mt-3 leading-relaxed text-stone">
                Pay the amount due as agreed with UK Enterprises. Once your payment arrives, we mark this order paid and it shows here and on your dashboard.
              </p>
              <Link href="/buyer" className="mt-8 inline-block text-gold hover:text-gold-bright">Back to your dashboard</Link>
            </div>
          ) : (
            <div className="border border-emerald/60 bg-vault p-8">
              <p className="font-display text-4xl font-semibold text-emerald">{ORDER_LABEL[order.status as OrderStatus] ?? order.status}</p>
              {order.payment_ref && (
                <>
                  <p className="mt-6 text-sm text-stone">Payment reference</p>
                  <p className="font-display text-3xl tracking-wider text-gold-bright">{order.payment_ref}</p>
                </>
              )}
              <Link href="/buyer" className="mt-8 inline-block text-gold hover:text-gold-bright">Back to your dashboard</Link>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
