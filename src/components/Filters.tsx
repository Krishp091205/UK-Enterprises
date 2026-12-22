import Link from 'next/link'
import { buttonClass } from '@/components/ui/Button'
import { CATEGORIES, CLARITY_GRADES, NATURES, type StoneFilters } from '@/lib/stones'
import { natureLabel } from '@/components/StoneCard'

const field = 'rounded-sm border border-line bg-vault px-3 py-2 text-sm text-ivory focus:border-gold'
const label = 'flex flex-col gap-1.5 text-sm text-stone'
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export function Filters({ filters }: { filters: StoneFilters }) {
  return (
    <form method="get" action="/catalogue" className="grid gap-4 rounded-md border border-line bg-vault p-5 sm:grid-cols-2 lg:grid-cols-4">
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
      <div className="flex items-end gap-3 sm:col-span-2">
        <button type="submit" className={buttonClass()}>Apply filters</button>
        <Link href="/catalogue" className={buttonClass('outline')}>Clear</Link>
      </div>
    </form>
  )
}
