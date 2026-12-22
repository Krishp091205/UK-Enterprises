import Link from 'next/link'
import { notFound } from 'next/navigation'
import { DemoBanner } from '@/components/DemoBanner'
import { requireRole } from '@/lib/auth'
import { formatINR, isUuid } from '@/lib/format'
import { ORDER_LABEL, type OrderStatus } from '@/lib/orders'
import { createClient } from '@/lib/supabase/server'
import { CheckoutForm } from './CheckoutForm'

export const metadata = { title: 'Payment' }

export const instant = false

export default async function PayPage({ params }: PageProps<'/pay/[orderId]'>) {
  const { orderId } = await params
  await requireRole('buyer')
  if (!isUuid(orderId)) notFound()
  const supabase = await createClient()
  const { data: order, error } = await supabase
    .from('orders').select('id,stone_id,amount_inr,status,payment_ref').eq('id', orderId).maybeSingle()
  if (error && error.code !== '22P02') throw new Error('Could not load order')
  if (!order) notFound()
  const [{ data: stone }, { data: settings }] = await Promise.all([
    supabase.from('stones').select('title,carat').eq('id', order.stone_id).maybeSingle(),
    supabase.from('payment_settings').select('demo_checkout').maybeSingle(),
  ])
  const demoCheckout = settings?.demo_checkout === true // off unless switched on; a failed read keeps it off
  const title = stone?.title ?? 'Your stone'
  const awaiting = order.status === 'awaiting_payment'

  return (
    <div className="mx-auto w-full max-w-5xl px-6 py-14">
      <Link href="/buyer" className="text-sm text-stone hover:text-gold-bright">Back to your dashboard</Link>
      <div className="mt-6 grid gap-10 lg:grid-cols-[1fr_1.1fr]">
        <section className="self-start rounded-md border border-line p-8">
          <p className="text-sm text-stone">Your order</p>
          <h1 className="mt-2 font-display text-4xl font-semibold leading-tight">{title}</h1>
          {stone && <p className="mt-1 text-stone">{stone.carat} ct</p>}
          <div className="mt-8 border-t border-line pt-6">
            <p className="text-sm text-stone">Amount due</p>
            <p className="font-display text-4xl sm:text-5xl text-gold-bright">{formatINR(order.amount_inr)}</p>
          </div>
        </section>
        <div className="flex flex-col gap-5">
          {awaiting && demoCheckout && <DemoBanner />}
          {awaiting && demoCheckout ? (
            <CheckoutForm orderId={order.id} amount={order.amount_inr} />
          ) : awaiting ? (
            <div className="rounded-md border border-line bg-vault p-8">
              <p className="font-display text-3xl font-semibold">Pay UK Enterprises directly</p>
              <p className="mt-3 leading-relaxed text-stone">
                Pay the amount due as agreed with UK Enterprises. Once your payment arrives, we mark this order paid and it shows here and on your dashboard.
              </p>
              <Link href="/buyer" className="mt-8 inline-block text-gold hover:text-gold-bright">Back to your dashboard</Link>
            </div>
          ) : (
            <div className="rounded-md border border-emerald/60 bg-vault p-8">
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
