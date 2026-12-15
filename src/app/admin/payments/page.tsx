import { requireRole } from '@/lib/auth'
import { formatINR } from '@/lib/format'
import { ORDER_LABEL, type OrderStatus } from '@/lib/orders'
import { paymentsSummary } from '@/lib/payments'
import { createClient } from '@/lib/supabase/server'
import { AwaitingPaymentControls, PayoutButton } from '../AdminControls'

export const instant = false

type Row = {
  id: string; amount_inr: number; commission_inr: number; status: OrderStatus; payment_ref: string | null
  stone: { title: string; seller: { seller_kind: string | null } | null } | null
  buyer: { full_name: string | null; business_name: string | null } | null
}

const ACTION: Partial<Record<OrderStatus, string>> = { paid: 'Start payout', payout_pending: 'Mark paid out' }

export default async function PaymentsPage() {
  await requireRole('admin')
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('orders')
    .select('id,amount_inr,commission_inr,status,payment_ref,stone:stones(title,seller:profiles(seller_kind)),buyer:profiles(full_name,business_name)')
    .order('created_at', { ascending: false })
  if (error) throw error
  const orders = (data ?? []) as unknown as Row[]
  const s = paymentsSummary(orders)
  const tiles = [
    { label: 'Total sales', value: s.totalSales, note: 'Paid orders, all stages' },
    { label: 'Commission earned', value: s.commissionEarned, note: '5% of paid orders' },
    { label: 'Pending payments', value: s.pendingPayments, note: 'Buyers yet to pay' },
    { label: 'Payouts due', value: s.payoutsDue, note: 'Owed to sellers now' },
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

      <h2 className="mt-12 font-display text-2xl font-semibold">Orders</h2>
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
                  <td className={`${td} font-mono text-xs text-stone`}>{o.payment_ref ?? '-'}</td>
                  <td className={td}>{action ? <PayoutButton orderId={o.id} label={action} /> : o.status === 'awaiting_payment' ? <AwaitingPaymentControls orderId={o.id} /> : null}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}
