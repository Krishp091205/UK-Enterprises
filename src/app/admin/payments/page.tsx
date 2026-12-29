import { Pager, pageNumber } from '@/components/ui/Pager'
import { requireRole } from '@/lib/accounts/auth'
import { formatINR } from '@/lib/shared/format'
import { ORDER_LABEL, type OrderStatus } from '@/lib/orders/orders'
import { createClient } from '@/lib/supabase/server'
import { AwaitingPaymentControls, PayoutButton } from '../AdminControls'

export const metadata = { title: 'Admin · Payments' }

export const instant = false

type Row = {
  id: string; amount_inr: number; commission_inr: number; status: OrderStatus; payment_ref: string | null
  stone: { title: string; seller: { seller_kind: string | null } | null } | null
  buyer: { full_name: string | null; business_name: string | null } | null
}

const ACTION: Partial<Record<OrderStatus, string>> = { paid: 'Start payout', payout_pending: 'Mark paid out' }

type Summary = { total_sales: number; commission_earned: number; pending_payments: number; payouts_due: number }

const PAGE_SIZE = 50

export default async function PaymentsPage({ searchParams }: PageProps<'/admin/payments'>) {
  await requireRole('admin')
  const page = pageNumber((await searchParams).page)
  const supabase = await createClient()
  const [list, sum] = await Promise.all([
    supabase
      .from('orders')
      // Each link names its foreign key: saved_stones (0022) is a second path from stones to profiles, and without the name the page fails.
      .select('id,amount_inr,commission_inr,status,payment_ref,stone:stones!orders_stone_id_fkey(title,seller:profiles!stones_seller_id_fkey(seller_kind)),buyer:profiles!orders_buyer_id_fkey(full_name,business_name)', { count: 'exact' })
      .order('created_at', { ascending: false }).order('id')
      .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1),
    supabase.rpc('payments_summary').single(),
  ])
  // PGRST103: the page is past the last order; show it as empty.
  if (list.error && list.error.code !== 'PGRST103') throw list.error
  if (sum.error) throw sum.error
  const orders = (list.data ?? []) as unknown as Row[]
  // Online payments the provider reported for the orders on this page (none while online payments are off).
  // A second payment for one order is 'duplicate' and listed apart, so it is never hidden by the first.
  const pageIds = orders.map((o) => o.id)
  const { data: onlineRows } = pageIds.length
    ? await supabase.from('online_payments').select('order_id,status,provider_payment_id,paid_paise').in('order_id', pageIds).in('status', ['paid', 'amount_mismatch', 'duplicate'])
    : { data: [] }
  type OnlineRow = { order_id: string; status: string; provider_payment_id: string | null; paid_paise: number | null }
  const rowsOnline = (onlineRows ?? []) as OnlineRow[]
  const online = new Map(rowsOnline.filter((r) => r.status !== 'duplicate').map((r) => [r.order_id, r]))
  const duplicates = (id: string) => rowsOnline.filter((r) => r.order_id === id && r.status === 'duplicate')
  const total = list.count ?? orders.length
  const s = sum.data as Summary
  const tiles = [
    { label: 'Total sales', value: s.total_sales, note: 'Paid orders, all stages' },
    { label: 'Commission earned', value: s.commission_earned, note: '5% of paid orders' },
    { label: 'Pending payments', value: s.pending_payments, note: 'Buyers yet to pay' },
    { label: 'Payouts due', value: s.payouts_due, note: 'Owed to sellers now' },
  ]
  const th = 'px-3 py-2.5 text-left text-xs font-medium text-stone'
  const td = 'px-3 py-3 align-top'
  const num = `${td} text-right tabular-nums`
  return (
    <section className="mx-auto w-full max-w-6xl px-6 py-12">
      <h1 className="font-display text-4xl font-semibold">Payments</h1>
      <p className="mt-2 text-stone">Mark an order paid once its money reaches UK Enterprises. Payout marks are a record only: pay sellers outside the site.</p>

      <dl className="mt-8 grid grid-cols-2 gap-px border border-line bg-line lg:grid-cols-4">
        {tiles.map((t) => (
          <div key={t.label} className="bg-vault px-5 py-6">
            <dt className="text-sm text-stone">{t.label}</dt>
            <dd className="mt-2 font-display text-4xl font-semibold tabular-nums text-gold-bright">{formatINR(t.value)}</dd>
            <p className="mt-1 text-xs text-stone">{t.note}</p>
          </div>
        ))}
      </dl>

      <h2 className="mt-12 font-display text-2xl font-semibold">Orders{list.count != null && ` (${total})`}</h2>
      <div className="mt-3 overflow-x-auto border border-line">
        <table className="w-full min-w-[56rem] text-sm">
          <thead className="bg-vault">
            <tr>
              <th className={th}>Order</th><th className={th}>Stone</th><th className={th}>Buyer</th>
              <th className={`${th} text-right`}>Amount</th><th className={`${th} text-right`}>Commission</th>
              <th className={`${th} text-right`}>Seller payout</th><th className={th}>Status</th><th className={th}>Payment ref</th><th className={th} />
            </tr>
          </thead>
          <tbody>
            {orders.length === 0 && <tr><td colSpan={9} className="px-3 py-8 text-stone">No orders yet. Create one from an enquiry.</td></tr>}
            {orders.map((o) => {
              const isPrivate = o.stone?.seller?.seller_kind === 'private'
              const action = ACTION[o.status]
              return (
                <tr key={o.id} className="border-t border-line">
                  <td className={`${td} font-mono text-xs`}>{o.id.slice(0, 8).toUpperCase()}</td>
                  <td className={td}>{o.stone?.title ?? 'Removed stone'}</td>
                  <td className={td}>
                    {o.buyer?.full_name ?? 'Unnamed'}
                    {o.buyer?.business_name && <span className="block text-xs text-stone">{o.buyer.business_name}</span>}
                  </td>
                  <td className={num}>{formatINR(o.amount_inr)}</td>
                  <td className={num}>{formatINR(o.commission_inr)}</td>
                  <td className={num}>
                    {isPrivate ? <span className="text-gold-bright">UK Enterprises</span> : formatINR(o.amount_inr - o.commission_inr)}
                  </td>
                  <td className={td}>{ORDER_LABEL[o.status]}</td>
                  <td className={`${td} font-mono text-xs text-stone`}>
                    {o.payment_ref ?? '-'}
                    {duplicates(o.id).map((d) => (
                      <span key={d.provider_payment_id ?? ''} className="mt-1 block font-sans text-ruby">Paid a second time online: {d.provider_payment_id}, {formatINR(Math.round((d.paid_paise ?? 0) / 100))}. Refund it in Razorpay.</span>
                    ))}
                    {online.get(o.id)?.status === 'paid' && <span className="mt-1 block font-sans text-emerald">Paid online: {online.get(o.id)!.provider_payment_id}</span>}
                    {online.get(o.id)?.status === 'amount_mismatch' && (
                      <span className="mt-1 block font-sans text-ruby">Online amount differs: {formatINR(Math.round((online.get(o.id)!.paid_paise ?? 0) / 100))} paid. Check with Razorpay before marking paid.</span>
                    )}
                  </td>
                  <td className={td}>{action ? <PayoutButton orderId={o.id} label={action} /> : o.status === 'awaiting_payment' ? <AwaitingPaymentControls orderId={o.id} defaultRef={online.get(o.id)?.status === 'paid' ? online.get(o.id)!.provider_payment_id ?? '' : ''} /> : null}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <Pager page={page} size={PAGE_SIZE} total={total} label="Order pages" href={(n) => (n > 1 ? `/admin/payments?page=${n}` : '/admin/payments')} />
    </section>
  )
}
