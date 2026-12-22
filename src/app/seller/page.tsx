import Link from 'next/link'
import { Placeholder } from '@/components/StoneCard'
import { StatusBadge } from '@/components/StatusBadge'
import { buttonClass } from '@/components/ui/Button'
import { requireRole } from '@/lib/auth'
import { formatINR } from '@/lib/format'
import { ownPaths, signPhotos } from '@/lib/stoneData'
import { createClient } from '@/lib/supabase/server'
import { RemoveButton } from './RemoveButton'

export const metadata = { title: 'My listings' }

export const instant = false

const payoutLabel: Record<string, string> = {
  awaiting_payment: 'Awaiting buyer payment',
  paid: 'Payment received',
  payout_pending: 'Payout pending',
  paid_out: 'Paid out',
}

type Row = { id: string; title: string; carat: number; price_inr: number | null; status: string; check_note: string | null; photos: string[] | null }
type Sale = { id: string; stone_id: string; amount_inr: number; commission_inr: number; status: string }

export default async function SellerPage() {
  const profile = await requireRole('seller')
  const supabase = await createClient()
  const loads = await Promise.all([
    supabase.from('stones').select('id,title,carat,price_inr,status,check_note,photos').eq('seller_id', profile.id).order('created_at', { ascending: false }),
    supabase.from('seller_orders').select('id,stone_id,amount_inr,commission_inr,status').order('created_at', { ascending: false }),
  ])
  const failed = loads.find((r) => r.error)
  if (failed) throw failed.error // show the error page, not an empty list that looks real
  const [{ data: stoneRows }, { data: saleRows }] = loads
  const stones = ((stoneRows ?? []) as Row[]).map((s) => ({ ...s, photos: ownPaths(s.photos, profile.id) }))
  const sales = (saleRows ?? []) as Sale[]
  const titles = new Map(stones.map((s) => [s.id, s.title]))
  const urls = await signPhotos(stones.map((s) => s.photos[0]).filter(Boolean))

  return (
    <div className="mx-auto w-full max-w-5xl px-6 py-14">
      <header className="mb-10 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl font-semibold leading-tight sm:text-5xl">Your stones</h1>
          <p className="mt-3 text-stone">New listings appear in the catalogue once they pass the factory check.</p>
        </div>
        <Link href="/seller/new" className={buttonClass('gold')}>Add stone</Link>
      </header>

      {stones.length === 0 ? (
        <div className="rounded-md border border-line px-6 py-16 text-center">
          <p className="font-display text-3xl">You have not listed a stone yet</p>
          <p className="mt-2 text-stone">Add your first stone with photos and a certificate to start the factory check.</p>
          <Link href="/seller/new" className={`${buttonClass('gold')} mt-6`}>Add stone</Link>
        </div>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-md border border-line">
          {stones.map((s) => (
            <li key={s.id} className="flex gap-5 bg-vault p-4">
              <div className="h-24 w-20 shrink-0 overflow-hidden border border-line">
                {urls.get(s.photos[0] ?? '') ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={urls.get(s.photos[0])} alt={s.title} className="h-full w-full object-cover" />
                ) : (
                  <Placeholder className="h-full w-full" />
                )}
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                  <h2 className="font-display text-xl font-semibold">{s.title}</h2>
                  <StatusBadge status={s.status} />
                </div>
                <p className="text-sm text-stone">{s.carat} ct, {formatINR(s.price_inr)}</p>
                {s.status === 'rejected' && s.check_note && (
                  <p className="border-l-2 border-ruby pl-3 text-sm text-ruby">Check note: {s.check_note}</p>
                )}
                {(s.status === 'pending_check' || s.status === 'rejected') && (
                  <div className="flex items-start gap-3">
                    <Link href={`/seller/${s.id}/edit`} className={buttonClass('outline')} aria-label={`Edit ${s.title}`}>Edit</Link>
                    <RemoveButton id={s.id} title={s.title} />
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      <section className="mt-16">
        <h2 className="font-display text-3xl font-semibold">My sales</h2>
        {sales.length === 0 ? (
          <p className="mt-3 text-stone">No sales yet. Orders for your stones will appear here.</p>
        ) : (
          <div className="mt-5 overflow-x-auto rounded-md border border-line">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line text-stone">
                <tr><th className="p-3 font-normal">Stone</th><th className="p-3 text-right font-normal">Amount</th><th className="p-3 text-right font-normal">Commission</th><th className="p-3 text-right font-normal">Your payout</th><th className="p-3 font-normal">Payout status</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {sales.map((o) => (
                  <tr key={o.id}>
                    <td className="p-3">{titles.get(o.stone_id) ?? 'Stone'}</td>
                    <td className="p-3 text-right">{formatINR(o.amount_inr)}</td>
                    <td className="p-3 text-right text-stone">{formatINR(o.commission_inr)}</td>
                    <td className="p-3 text-right text-gold-bright">{formatINR(o.amount_inr - o.commission_inr)}</td>
                    <td className="p-3">{payoutLabel[o.status] ?? o.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
