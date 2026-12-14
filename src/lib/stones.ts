export const CLARITY_GRADES = ['FL', 'IF', 'VVS1', 'VVS2', 'VS1', 'VS2', 'SI1', 'SI2', 'I1', 'I2', 'I3'] as const
export const CATEGORIES = ['diamond', 'gem', 'pearl', 'artificial'] as const
export const NATURES = ['natural', 'lab_grown', 'artificial'] as const
export const SORTS = ['newest', 'price_asc', 'price_desc', 'carat_desc'] as const

export type Clarity = (typeof CLARITY_GRADES)[number]
export type Category = (typeof CATEGORIES)[number]
export type Nature = (typeof NATURES)[number]
export type Sort = (typeof SORTS)[number]

export type StoneFilters = {
  category?: Category
  nature?: Nature
  minCarat?: number
  maxCarat?: number
  clarity?: Clarity
  minPrice?: number
  maxPrice?: number
  sort: Sort
}

export function sellerLabel(kind: 'open' | 'private'): string {
  return kind === 'private' ? 'UK Enterprises Collection' : 'Verified seller'
}

function oneOf<T extends string>(list: readonly T[], v: string | null): T | undefined {
  return v !== null && (list as readonly string[]).includes(v) ? (v as T) : undefined
}

const MAX_CARAT = 1000
const MAX_PRICE = 1e12

function num(v: string | null, max: number): number | undefined {
  if (v === null || v.trim() === '') return undefined
  const n = Number(v)
  return Number.isFinite(n) && n >= 0 && n <= max ? n : undefined
}

export function parseFilters(params: URLSearchParams): StoneFilters {
  const f: StoneFilters = { sort: oneOf(SORTS, params.get('sort')) ?? 'newest' }
  const category = oneOf(CATEGORIES, params.get('category'))
  const nature = oneOf(NATURES, params.get('nature'))
  const clarity = oneOf(CLARITY_GRADES, params.get('clarity'))
  const minCarat = num(params.get('minCarat'), MAX_CARAT)
  const maxCarat = num(params.get('maxCarat'), MAX_CARAT)
  const minPrice = num(params.get('minPrice'), MAX_PRICE)
  const maxPrice = num(params.get('maxPrice'), MAX_PRICE)
  if (category) f.category = category
  if (nature) f.nature = nature
  if (clarity) f.clarity = clarity
  if (minCarat !== undefined) f.minCarat = minCarat
  if (maxCarat !== undefined) f.maxCarat = maxCarat
  if (minPrice !== undefined) f.minPrice = minPrice
  if (maxPrice !== undefined) f.maxPrice = maxPrice
  return f
}

/** Keeps only paths inside the stone's seller folder, rejecting traversal ('..'). */
export function ownPaths(paths: string[] | null | undefined, sellerId: string): string[] {
  return (paths ?? []).filter((p) => p.startsWith(`${sellerId}/`) && !p.includes('..'))
}
