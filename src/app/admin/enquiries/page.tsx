import { Pager, pageNumber } from '@/components/ui/Pager'
import { requireRole } from '@/lib/accounts/auth'
import { formatDateIST, formatINR } from '@/lib/shared/format'
import { createClient } from '@/lib/supabase/server'
import { heldUntil, releaseExpiredReservations } from '@/lib/orders/reservations'
import { EnquiryControls, ReleaseButton } from '../AdminControls'

export const metadata = { title: 'Admin · Enquiries' }

export const instant = false

type E = {
  id: string; kind: string; message: string; admin_reply: string | null; status: string; created_at: string
  buyer: { full_name: string | null; business_name: string | null } | null
  stone: { id: string; title: string; price_inr: number | null; status: string } | null
}

const fmt = formatDateIST

const PAGE_SIZE = 50

export default async function EnquiriesPage({ searchParams }: PageProps<'/admin/enquiries'>) {
  await requireRole('admin')
  await releaseExpiredReservations()
  const page = pageNumber((await searchParams).page)
  const supabase = await createClient()
  const loads = await Promise.all([
    supabase.from('enquiries')
      .select('id,kind,message,admin_reply,status,created_at,buyer:profiles!enquiries_buyer_id_fkey(full_name,business_name),stone:stones!enquiries_stone_id_fkey(id,title,price_inr,status)', { count: 'exact' })
      .in('status', ['open', 'replied']).order('created_at', { ascending: false }).order('id')
      .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1),
    supabase.from('stones').select('id,title').eq('status', 'reserved').order('title'),
    supabase.from('orders').select('stone_id,buyer:profiles!orders_buyer_id_fkey(full_name,business_name)').neq('status', 'paid_out'),
    supabase.from('enquiries').select('stone_id,buyer:profiles!enquiries_buyer_id_fkey(full_name,business_name)').eq('kind', 'reservation').in('status', ['open', 'replied']),
  ])
  // PGRST103 on the list: the page is past the last enquiry; show it as empty.
  const failed = loads.find((r, i) => r.error && !(i === 0 && r.error.code === 'PGRST103'))
  if (failed) throw failed.error // show the error page, not an empty list that looks real
  const [{ data }, { data: reserved }, { data: unfinished }, { data: holds }] = loads
  type B = { full_name: string | null; business_name: string | null } | null
  const name = (b: B) => (b ? b.full_name ?? b.business_name ?? 'Unnamed buyer' : 'Unknown buyer')
  const holder = new Map<string, string>()
  for (const h of (holds ?? []) as unknown as { stone_id: string; buyer: B }[]) holder.set(h.stone_id, name(h.buyer))
  for (const o of (unfinished ?? []) as unknown as { stone_id: string; buyer: B }[]) holder.set(o.stone_id, name(o.buyer))
  const enquiries = (data ?? []) as unknown as E[]
  const total = loads[0].count ?? enquiries.length
  const held = new Set((unfinished ?? []).map((o) => o.stone_id as string))
  return (
    <section className="mx-auto w-full max-w-6xl px-6 py-12">
      <h1 className="font-display text-4xl font-semibold">Enquiries{loads[0].count != null && ` (${total})`}</h1>
      {enquiries.length === 0 ? (
        page === 1 && <p className="mt-6 border border-line px-6 py-10 text-stone">No open enquiries.</p>
      ) : (
        <ul className="mt-6 flex flex-col gap-5">
          {enquiries.map((e) => {
            const sellable = e.stone && !held.has(e.stone.id) && (e.stone.status === 'verified' || (e.stone.status === 'reserved' && e.kind === 'reservation'))
            return (
              <li key={e.id} className="border border-line bg-vault p-5">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                  <h2 className="font-display text-2xl font-semibold">{e.stone?.title ?? 'Removed stone'}</h2>
                  <span className="text-xs text-stone">{fmt(e.created_at)} · {e.kind === 'reservation' ? `Reservation until ${heldUntil(e.created_at)} · ` : ''}{e.status === 'replied' ? 'Replied' : 'Open'}</span>
                </div>
                <p className="mt-1 text-sm text-stone">
                  {e.buyer?.full_name ?? 'Unnamed buyer'}{e.buyer?.business_name ? `, ${e.buyer.business_name}` : ''}
                  {' '}· Listed at {formatINR(e.stone?.price_inr ?? null)}
                </p>
                <p className="mt-3 border-l-2 border-line pl-3">{e.message}</p>
                {sellable ? (
                  <div className="mt-5"><EnquiryControls id={e.id} price={e.stone!.price_inr} hasOrderPrice={e.stone!.price_inr !== null} current={e.admin_reply} /></div>
                ) : (
                  <p className="mt-4 text-sm text-stone">
                    {e.stone && held.has(e.stone.id) ? 'This stone already has an unfinished order.'
                      : e.stone?.status === 'reserved' ? `This stone is reserved by ${holder.get(e.stone.id) ?? 'another buyer'}.`
                      : 'This stone is not available for sale.'}
                  </p>
                )}
              </li>
            )
          })}
        </ul>
      )}
      <Pager page={page} size={PAGE_SIZE} total={total} label="Enquiry pages" href={(n) => (n > 1 ? `/admin/enquiries?page=${n}` : '/admin/enquiries')} />

      <h2 className="mt-14 font-display text-2xl font-semibold">Reserved stones</h2>
      <ul className="mt-3 divide-y divide-line border border-line">
        {(reserved ?? []).length === 0 && <li className="px-4 py-6 text-stone">No stones are reserved.</li>}
        {(reserved ?? []).map((s) => (
          <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <span>{s.title} <span className="text-sm text-stone">· held by {holder.get(s.id) ?? 'unknown'}</span></span>
            {held.has(s.id) ? <span className="text-sm text-stone">Has an unfinished order</span> : <ReleaseButton stoneId={s.id} />}
          </li>
        ))}
      </ul>
    </section>
  )
}
