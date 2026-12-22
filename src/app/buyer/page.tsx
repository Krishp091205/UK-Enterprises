import Link from 'next/link'
import { buttonClass } from '@/components/ui/Button'
import { requireRole } from '@/lib/auth'
import { formatINR } from '@/lib/format'
import { ORDER_LABEL, type OrderStatus } from '@/lib/orders'
import { createClient } from '@/lib/supabase/server'
import { RESERVATION_HOURS, heldUntil, releaseExpiredReservations } from '@/lib/reservations'

export const metadata = { title: 'My enquiries and orders' }

export const instant = false

type Enquiry = { id: string; stone_id: string; message: string; admin_reply: string | null; status: string; kind: string; created_at: string }
type Order = { id: string; stone_id: string; amount_inr: number; status: OrderStatus; payment_ref: string | null }

function Section({ title, empty, children, isEmpty }: { title: string; empty: string; children: React.ReactNode; isEmpty: boolean }) {
  return (
    <section className="mt-14">
      <h2 className="font-display text-3xl font-semibold">{title}</h2>
      {isEmpty ? <p className="mt-3 text-stone">{empty}</p> : <div className="mt-5">{children}</div>}
    </section>
  )
}

export default async function BuyerPage() {
  const profile = await requireRole('buyer')
  await releaseExpiredReservations()
  const supabase = await createClient()
  const loads = await Promise.all([
    supabase.from('enquiries').select('id,stone_id,message,admin_reply,status,kind,created_at').eq('buyer_id', profile.id).order('created_at', { ascending: false }),
    supabase.from('orders').select('id,stone_id,amount_inr,status,payment_ref').eq('buyer_id', profile.id).order('created_at', { ascending: false }),
  ])
  const failed = loads.find((r) => r.error)
  if (failed) throw failed.error // show the error page, not an empty list that looks real
  const [{ data: enqRows }, { data: orderRows }] = loads
  const enquiries = (enqRows ?? []) as Enquiry[]
  const orders = (orderRows ?? []) as Order[]
  const ids = [...new Set([...enquiries.map((e) => e.stone_id), ...orders.map((o) => o.stone_id)])]
  const { data: stoneRows, error: stoneError } = ids.length
    ? await supabase.from('stones').select('id,title,status').in('id', ids)
    : { data: [] as { id: string; title: string; status: string }[], error: null }
  if (stoneError) throw stoneError
  const stones = new Map((stoneRows ?? []).map((s) => [s.id, s]))
  const titleOf = (id: string) => stones.get(id)?.title ?? 'Stone no longer listed'

  const reservations = enquiries.filter((e) => e.kind === 'reservation')
  const asked = enquiries.filter((e) => e.kind !== 'reservation')

  return (
    <div className="mx-auto w-full max-w-5xl px-6 py-14">
      <header>
        <h1 className="font-display text-4xl font-semibold leading-tight sm:text-5xl">Your dashboard</h1>
        <p className="mt-3 text-stone">Enquiries, reservations and orders in one place.</p>
      </header>

      <Section title="My enquiries" isEmpty={asked.length === 0} empty="You have not sent an enquiry yet. Open a stone in the catalogue and choose Enquire.">
        <ul className="divide-y divide-line overflow-hidden rounded-md border border-line">
          {asked.map((e) => (
            <li key={e.id} className="bg-vault p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                <Link href={`/stone/${e.stone_id}`} className="font-display text-xl font-semibold hover:text-gold-bright">{titleOf(e.stone_id)}</Link>
                <span className="text-xs text-stone">{e.status === 'open' ? 'Open' : e.status === 'replied' ? 'Replied' : 'Closed'}</span>
              </div>
              <p className="mt-2 text-sm text-stone">You wrote: <span className="text-ivory">{e.message}</span></p>
              {e.admin_reply ? (
                <p className="mt-3 border-l-2 border-gold pl-3 text-sm">{e.admin_reply}</p>
              ) : (
                <p className="mt-3 text-sm text-stone">Awaiting reply</p>
              )}
            </li>
          ))}
        </ul>
      </Section>

      <Section title="My reservations" isEmpty={reservations.length === 0} empty={`No reservations yet. Reserve a verified stone to hold it for ${RESERVATION_HOURS} hours while we arrange your order.`}>
        <ul className="divide-y divide-line overflow-hidden rounded-md border border-line">
          {reservations.map((e) => (
            <li key={e.id} className="flex flex-wrap items-baseline justify-between gap-x-4 bg-vault p-5">
              <Link href={`/stone/${e.stone_id}`} className="font-display text-xl font-semibold hover:text-gold-bright">{titleOf(e.stone_id)}</Link>
              <span className="text-sm text-stone">{e.admin_reply ?? 'Awaiting reply'}</span>
              <span className="w-full text-xs text-stone">
                {e.status === 'closed' ? 'No longer held' : `Held until ${heldUntil(e.created_at)}`}
              </span>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="My orders" isEmpty={orders.length === 0} empty="No orders yet. Once we confirm a reservation, your order appears here for payment.">
        <ul className="divide-y divide-line overflow-hidden rounded-md border border-line">
          {orders.map((o) => (
            <li key={o.id} className="flex flex-wrap items-center justify-between gap-4 bg-vault p-5">
              <div>
                <p className="font-display text-xl font-semibold">{titleOf(o.stone_id)}</p>
                <p className="mt-1 text-gold-bright">{formatINR(o.amount_inr)}</p>
              </div>
              <div className="flex flex-col items-end gap-2 text-sm">
                <span className={o.status === 'awaiting_payment' ? 'text-gold-bright' : 'text-emerald'}>{ORDER_LABEL[o.status] ?? o.status}</span>
                {o.status === 'awaiting_payment' ? (
                  <Link href={`/pay/${o.id}`} className={buttonClass('gold')}>Pay now</Link>
                ) : o.payment_ref ? (
                  <span className="text-stone">Ref {o.payment_ref}</span>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      </Section>
    </div>
  )
}
