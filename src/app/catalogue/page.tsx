import Link from 'next/link'
import { Filters } from '@/components/catalogue/Filters'
import { StoneCard } from '@/components/catalogue/StoneCard'
import { Pager, pageNumber } from '@/components/ui/Pager'
import { buttonClass } from '@/components/ui/Button'
import { createClient } from '@/lib/supabase/server'
import { parseFilters } from '@/lib/stones/stones'
import { applyFilters } from '@/lib/stones/catalogueQuery'
import { releaseExpiredReservations } from '@/lib/orders/reservations'
import { CARD_COLUMNS, signPhotos, type StoneCard as Stone } from '@/lib/stones/stoneData'

export const metadata = { title: 'Catalogue' }

export const instant = false

const PAGE_SIZE = 48

export default async function CataloguePage({ searchParams }: PageProps<'/catalogue'>) {
  const raw = await searchParams
  const params = new URLSearchParams()
  for (const [k, v] of Object.entries(raw)) if (typeof v === 'string') params.set(k, v)
  const f = parseFilters(params)
  const page = pageNumber(params.get('page'))

  // The client comes first: it marks the page as per-visitor, and the release reads the clock, which prerendering refuses.
  const supabase = await createClient() // listed_stones decides which tiers are visible (migration 0020)
  await releaseExpiredReservations()
  let q = supabase.from('listed_stones').select(CARD_COLUMNS, { count: 'exact' }).in('status', ['verified', 'reserved'])
  q = applyFilters(q, f)
  q =
    f.sort === 'price_asc' ? q.order('price_inr', { ascending: true, nullsFirst: false })
    : f.sort === 'price_desc' ? q.order('price_inr', { ascending: false, nullsFirst: false })
    : f.sort === 'carat_desc' ? q.order('carat', { ascending: false })
    : q.order('created_at', { ascending: false })
  q = q.order('id') // tie-break so pages never repeat or skip a stone
  const res = await q.range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1)
  // PGRST103: the page is past the last stone; show it as empty, not as a load error.
  const error = res.error?.code === 'PGRST103' ? null : res.error
  const data = error ? null : res.data
  const total = res.count ?? 0
  const pageHref = (n: number) => {
    const next = new URLSearchParams(params)
    if (n > 1) next.set('page', String(n))
    else next.delete('page')
    const qs = next.toString()
    return qs ? `/catalogue?${qs}` : '/catalogue'
  }
  // listed_stones keeps only photo paths inside the seller's own folder, so they are safe to sign.
  const stones = (data ?? []) as unknown as Stone[]

  const firstPhotos = stones.map((s) => s.photos?.[0]).filter((p): p is string => !!p)
  const urls = await signPhotos(firstPhotos)

  return (
    <div className="mx-auto w-full max-w-6xl px-6 py-14">
      <header className="mb-10 max-w-2xl">
        <h1 className="font-display text-5xl font-semibold leading-tight">The catalogue</h1>
        <p className="mt-3 leading-relaxed text-stone">
          Every stone here has passed a factory check before it was listed.
        </p>
      </header>
      <Filters filters={f} />
      <p className="mt-8 mb-5 text-sm text-stone">{!error && `${total} ${total === 1 ? 'stone' : 'stones'}`}</p>
      {error ? (
        <p role="alert" className="border border-ruby p-6 text-ruby">The catalogue could not be loaded. Try again in a moment.</p>
      ) : stones.length === 0 ? (
        <div className="border border-line px-6 py-16 text-center">
          <p className="font-display text-3xl">No stones match these filters</p>
          <p className="mt-2 text-stone">Try fewer words, widen the carat or price range, or clear the filters to see everything.</p>
          <Link href="/catalogue" className={`${buttonClass('outline')} mt-6`}>Clear filters</Link>
        </div>
      ) : (
        <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {stones.map((s) => (
            <StoneCard key={s.id} stone={s} photoUrl={s.photos?.[0] ? urls.get(s.photos[0]) : undefined} />
          ))}
        </ul>
      )}
      <Pager page={page} size={PAGE_SIZE} total={total} label="Catalogue pages" href={pageHref} />
    </div>
  )
}
