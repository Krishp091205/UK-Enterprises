import Link from 'next/link'
import { Filters } from '@/components/Filters'
import { StoneCard } from '@/components/StoneCard'
import { Pager, pageNumber } from '@/components/Pager'
import { buttonClass } from '@/components/ui/Button'
import { createClient } from '@/lib/supabase/server'
import { parseFilters } from '@/lib/stones'
import { releaseExpiredReservations } from '@/lib/reservations'
import { CARD_COLUMNS, ownPaths, signPhotos, type StoneCard as Stone } from '@/lib/stoneData'

export const metadata = { title: 'Catalogue' }

export const instant = false

const PAGE_SIZE = 48

export default async function CataloguePage({ searchParams }: PageProps<'/catalogue'>) {
  const raw = await searchParams
  const params = new URLSearchParams()
  for (const [k, v] of Object.entries(raw)) if (typeof v === 'string') params.set(k, v)
  const f = parseFilters(params)
  const page = pageNumber(params.get('page'))

  const supabase = await createClient() // RLS decides which tiers are visible
  await releaseExpiredReservations() // after createClient: it reads the clock, which prerendering refuses
  let q = supabase.from('stones').select(`${CARD_COLUMNS},seller_id`, { count: 'exact' }).in('status', ['verified', 'reserved'])
  if (f.category) q = q.eq('category', f.category)
  if (f.nature) q = q.eq('nature', f.nature)
  if (f.clarity) q = q.eq('clarity', f.clarity)
  if (f.minCarat !== undefined) q = q.gte('carat', f.minCarat)
  if (f.maxCarat !== undefined) q = q.lte('carat', f.maxCarat)
  if (f.minPrice !== undefined) q = q.gte('price_inr', f.minPrice)
  if (f.maxPrice !== undefined) q = q.lte('price_inr', f.maxPrice)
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
  // seller_id is used here only to vet storage paths; it is stripped before rendering.
  const rows = (data ?? []) as unknown as (Stone & { seller_id: string })[]
  const stones: Stone[] = rows.map(({ seller_id, photos, ...rest }) => ({ ...rest, photos: ownPaths(photos, seller_id) }))

  const firstPhotos = stones.map((s) => s.photos?.[0]).filter((p): p is string => !!p)
  const urls = await signPhotos(firstPhotos)

  return (
    <div className="mx-auto w-full max-w-6xl px-6 py-14">
      <header className="mb-10 max-w-2xl">
        <h1 className="font-display text-4xl font-semibold leading-tight sm:text-5xl">The catalogue</h1>
        <p className="mt-3 leading-relaxed text-stone">
          Every stone here has passed a factory check before it was listed.
        </p>
      </header>
      <Filters filters={f} />
      <p className="mt-8 mb-5 text-sm text-stone">{total} {total === 1 ? 'stone' : 'stones'}</p>
      {error ? (
        <p role="alert" className="rounded-md border border-ruby p-6 text-ruby">The catalogue could not be loaded. Try again in a moment.</p>
      ) : stones.length === 0 ? (
        <div className="rounded-md border border-line px-6 py-16 text-center">
          <p className="font-display text-3xl">No stones match these filters</p>
          <p className="mt-2 text-stone">Widen the carat or price range, or clear the filters to see everything.</p>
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
