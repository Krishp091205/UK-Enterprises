import Link from 'next/link'
import { buttonClass } from '@/components/ui/Button'
import { CERT_LAB_NAMES, CERT_LABS } from '@/lib/stones/certificates'
import { SELLER_LABELS, activeFilters } from '@/lib/stones/catalogueQuery'
import { CATEGORIES, CLARITY_GRADES, MAX_SEARCH, NATURES, SELLERS, type StoneFilters } from '@/lib/stones/stones'
import { natureLabel } from '@/components/catalogue/StoneCard'

const field = 'rounded-sm border border-line bg-vault px-3 py-2 text-sm text-ivory focus:border-gold'
const label = 'flex flex-col gap-1.5 text-sm text-stone'
const check = 'flex items-center gap-2 text-sm text-stone'
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export function Filters({ filters }: { filters: StoneFilters }) {
  const active = activeFilters(filters)
  return (
    <div>
      <form method="get" action="/catalogue" role="search" aria-label="Search the catalogue" className="grid gap-4 border border-line bg-vault p-5 sm:grid-cols-2 lg:grid-cols-4">
        <label className={`${label} sm:col-span-2 lg:col-span-4`}>Search
          <input
            name="q" type="search" maxLength={MAX_SEARCH} defaultValue={filters.q}
            placeholder="Stone name, colour or cut, for example blue sapphire or oval"
            className={field}
          />
        </label>
        <label className={label}>Category
          <select name="category" defaultValue={filters.category ?? ''} className={field}>
            <option value="">All</option>
            {CATEGORIES.map((c) => <option key={c} value={c}>{cap(c)}</option>)}
          </select>
        </label>
        <label className={label}>Nature
          <select name="nature" defaultValue={filters.nature ?? ''} className={field}>
            <option value="">All</option>
            {NATURES.map((n) => <option key={n} value={n}>{natureLabel[n]}</option>)}
          </select>
        </label>
        <label className={label}>Clarity
          <select name="clarity" defaultValue={filters.clarity ?? ''} className={field}>
            <option value="">Any</option>
            {CLARITY_GRADES.map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
        </label>
        <label className={label}>Sort by
          <select name="sort" defaultValue={filters.sort} className={field}>
            <option value="newest">Newest</option>
            <option value="price_asc">Price, low to high</option>
            <option value="price_desc">Price, high to low</option>
            <option value="carat_desc">Carat, largest first</option>
          </select>
        </label>
        <div className={label}>Carat
          <div className="flex gap-2">
            <input name="minCarat" type="number" min="0" step="0.01" placeholder="Min" aria-label="Minimum carat" defaultValue={filters.minCarat} className={`${field} w-full`} />
            <input name="maxCarat" type="number" min="0" step="0.01" placeholder="Max" aria-label="Maximum carat" defaultValue={filters.maxCarat} className={`${field} w-full`} />
          </div>
        </div>
        <div className={label}>Price (₹)
          <div className="flex gap-2">
            <input name="minPrice" type="number" min="0" step="1" placeholder="Min" aria-label="Minimum price" defaultValue={filters.minPrice} className={`${field} w-full`} />
            <input name="maxPrice" type="number" min="0" step="1" placeholder="Max" aria-label="Maximum price" defaultValue={filters.maxPrice} className={`${field} w-full`} />
          </div>
        </div>
        <label className={label}>Certificate lab
          <select name="lab" defaultValue={filters.lab ?? ''} className={field}>
            <option value="">Any</option>
            {CERT_LABS.map((l) => <option key={l} value={l}>{CERT_LAB_NAMES[l]}</option>)}
          </select>
        </label>
        <label className={label}>Seller
          <select name="seller" defaultValue={filters.seller ?? ''} className={field}>
            <option value="">Any</option>
            {SELLERS.map((s) => <option key={s} value={s}>{SELLER_LABELS[s]}</option>)}
          </select>
        </label>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 sm:col-span-2">
          <label className={check}>
            <input type="checkbox" name="certified" value="1" defaultChecked={filters.certified} className="accent-gold" />
            Certified stones only
          </label>
          <label className={check}>
            <input type="checkbox" name="available" value="1" defaultChecked={filters.available} className="accent-gold" />
            Hide reserved stones
          </label>
        </div>
        <div className="flex items-end gap-3 sm:col-span-2">
          <button type="submit" className={buttonClass()}>Apply filters</button>
          <Link href="/catalogue" className={buttonClass('outline')}>Clear</Link>
        </div>
      </form>
      {active.length > 0 && (
        <ul aria-label="Filters in use" className="mt-4 flex flex-wrap gap-2">
          {active.map((a) => (
            <li key={a.key}>
              <Link
                href={a.href}
                aria-label={`Remove filter ${a.label}`}
                className="inline-flex items-center gap-2 rounded-full border border-line px-3 py-1 text-sm text-ivory hover:border-gold"
              >
                {a.label}<span aria-hidden className="text-stone">×</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
