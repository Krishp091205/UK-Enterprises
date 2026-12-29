import { CERT_LAB_NAMES } from '@/lib/stones/certificates'
import { formatINR } from '@/lib/shared/format'
import { searchWords, sellerLabel, type StoneFilters } from '@/lib/stones/stones'

/** The few query-builder calls the catalogue uses, so the filters can be tested without a database. */
export interface FilterQuery<Q> {
  eq(column: string, value: string | number | boolean): Q
  gte(column: string, value: number): Q
  lte(column: string, value: number): Q
  or(filters: string): Q
}

const SEARCH_COLUMNS = ['title', 'colour', 'cut'] as const

export const SELLER_LABELS = { collection: sellerLabel('private'), verified: sellerLabel('open') } as const

/** One PostgREST "or" filter where every search word must appear in the title, colour or cut.
 *  The words come from searchText, so they hold only letters and digits and cannot break the filter. */
export function searchFilter(q: string | undefined): string | undefined {
  const words = searchWords(q)
  if (words.length === 0) return undefined
  const one = (w: string) => `or(${SEARCH_COLUMNS.map((c) => `${c}.ilike.*${w}*`).join(',')})`
  return words.length === 1 ? SEARCH_COLUMNS.map((c) => `${c}.ilike.*${words[0]}*`).join(',') : `and(${words.map(one).join(',')})`
}

/** Adds the visitor's filters to a listed_stones query. Visibility (tiers, private columns) stays with the view. */
export function applyFilters<Q extends FilterQuery<Q>>(query: Q, f: StoneFilters): Q {
  let q = query
  const search = searchFilter(f.q)
  if (search) q = q.or(search)
  if (f.category) q = q.eq('category', f.category)
  if (f.nature) q = q.eq('nature', f.nature)
  if (f.clarity) q = q.eq('clarity', f.clarity)
  if (f.minCarat !== undefined) q = q.gte('carat', f.minCarat)
  if (f.maxCarat !== undefined) q = q.lte('carat', f.maxCarat)
  if (f.minPrice !== undefined) q = q.gte('price_inr', f.minPrice)
  if (f.maxPrice !== undefined) q = q.lte('price_inr', f.maxPrice)
  if (f.certified) q = q.eq('has_certificate', true)
  if (f.lab) q = q.eq('cert_lab', f.lab)
  if (f.available) q = q.eq('status', 'verified')
  if (f.seller) q = q.eq('seller_label', SELLER_LABELS[f.seller])
  return q
}

/** The filters as link parameters, without the page number; used for "remove this filter" links. */
export function filterParams(f: StoneFilters): URLSearchParams {
  const out = new URLSearchParams()
  for (const [k, v] of Object.entries(f)) {
    if (v === undefined || (k === 'sort' && v === 'newest')) continue
    out.set(k, v === true ? '1' : String(v))
  }
  return out
}

const NATURE_NAMES: Record<string, string> = { natural: 'Natural', lab_grown: 'Lab-grown', artificial: 'Artificial' }
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** The filters that are set, each with a short label and the link that shows the catalogue without it. */
export function activeFilters(f: StoneFilters): { key: string; label: string; href: string }[] {
  const label = (k: keyof StoneFilters): string | undefined => {
    switch (k) {
      case 'q': return f.q && `“${f.q}”`
      case 'category': return f.category && cap(f.category)
      case 'nature': return f.nature && NATURE_NAMES[f.nature]
      case 'clarity': return f.clarity && `Clarity ${f.clarity}`
      case 'minCarat': return f.minCarat !== undefined ? `From ${f.minCarat} ct` : undefined
      case 'maxCarat': return f.maxCarat !== undefined ? `Up to ${f.maxCarat} ct` : undefined
      case 'minPrice': return f.minPrice !== undefined ? `From ${formatINR(f.minPrice)}` : undefined
      case 'maxPrice': return f.maxPrice !== undefined ? `Up to ${formatINR(f.maxPrice)}` : undefined
      case 'certified': return f.certified && 'Certified'
      case 'lab': return f.lab && CERT_LAB_NAMES[f.lab]
      case 'available': return f.available && 'Available now'
      case 'seller': return f.seller && SELLER_LABELS[f.seller]
      default: return undefined
    }
  }
  const out: { key: string; label: string; href: string }[] = []
  for (const k of Object.keys(f) as (keyof StoneFilters)[]) {
    const text = label(k)
    if (!text) continue
    const rest = filterParams(f)
    rest.delete(k)
    const qs = rest.toString()
    out.push({ key: k, label: text, href: qs ? `/catalogue?${qs}` : '/catalogue' })
  }
  return out
}
