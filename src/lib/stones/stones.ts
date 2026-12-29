import { CERT_LABS, type CertLab } from '@/lib/stones/certificates'

export const CLARITY_GRADES = ['FL', 'IF', 'VVS1', 'VVS2', 'VS1', 'VS2', 'SI1', 'SI2', 'I1', 'I2', 'I3'] as const
export const CATEGORIES = ['diamond', 'gem', 'pearl', 'artificial'] as const
export const NATURES = ['natural', 'lab_grown', 'artificial'] as const
export const SORTS = ['newest', 'price_asc', 'price_desc', 'carat_desc'] as const

export type Clarity = (typeof CLARITY_GRADES)[number]
export type Category = (typeof CATEGORIES)[number]
export type Nature = (typeof NATURES)[number]
export type Sort = (typeof SORTS)[number]

export const SELLERS = ['collection', 'verified'] as const
export type SellerFilter = (typeof SELLERS)[number]

export type StoneFilters = {
  /** Words to look for in the title, colour and cut (search box). */
  q?: string
  category?: Category
  nature?: Nature
  minCarat?: number
  maxCarat?: number
  clarity?: Clarity
  minPrice?: number
  maxPrice?: number
  /** Only stones with a checked certificate. */
  certified?: true
  /** Only stones certified by this lab (lists from migration 0021). */
  lab?: CertLab
  /** Only stones that are not reserved. */
  available?: true
  seller?: SellerFilter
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

export const MAX_SEARCH = 60
const MAX_WORDS = 5

/** The search box text cut down to plain words: letters (with their accents) and digits only, at most 5 words and 60 characters.
 *  Everything else (commas, brackets, dots, quotes, %, *, \\) is dropped, so a word can never change the
 *  database filter it is placed in. Returns undefined when nothing is left. */
export function searchText(v: string | null): string | undefined {
  if (v === null) return undefined
  const words = v
    .normalize('NFKC')
    .slice(0, MAX_SEARCH * 2)
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter(Boolean)
    .slice(0, MAX_WORDS)
  const text = words.join(' ').slice(0, MAX_SEARCH).trim()
  return text || undefined
}

/** The words of a parsed search, for matching each one on its own. */
export function searchWords(q: string | undefined): string[] {
  return q ? q.split(' ').filter(Boolean) : []
}

/** A "from" and "up to" pair in the right order: a visitor who types them the wrong way round
 *  (from 5 ct up to 1 ct) gets the stones between 1 and 5 ct, not an empty catalogue. */
export function range(min: number | undefined, max: number | undefined): [number | undefined, number | undefined] {
  return min !== undefined && max !== undefined && min > max ? [max, min] : [min, max]
}

const yes = (v: string | null) => v === '1' || v === 'true' || v === 'on'

export function parseFilters(params: URLSearchParams): StoneFilters {
  const f: StoneFilters = { sort: oneOf(SORTS, params.get('sort')) ?? 'newest' }
  const q = searchText(params.get('q'))
  if (q) f.q = q
  const category = oneOf(CATEGORIES, params.get('category'))
  const nature = oneOf(NATURES, params.get('nature'))
  const clarity = oneOf(CLARITY_GRADES, params.get('clarity'))
  const [minCarat, maxCarat] = range(num(params.get('minCarat'), MAX_CARAT), num(params.get('maxCarat'), MAX_CARAT))
  const [minPrice, maxPrice] = range(num(params.get('minPrice'), MAX_PRICE), num(params.get('maxPrice'), MAX_PRICE))
  if (category) f.category = category
  if (nature) f.nature = nature
  if (clarity) f.clarity = clarity
  if (minCarat !== undefined) f.minCarat = minCarat
  if (maxCarat !== undefined) f.maxCarat = maxCarat
  if (minPrice !== undefined) f.minPrice = minPrice
  if (maxPrice !== undefined) f.maxPrice = maxPrice
  const lab = oneOf(CERT_LABS, params.get('lab'))
  if (lab) f.lab = lab
  if (yes(params.get('certified'))) f.certified = true
  if (yes(params.get('available'))) f.available = true
  const seller = oneOf(SELLERS, params.get('seller'))
  if (seller) f.seller = seller
  return f
}

/** Keeps only paths inside the stone's seller folder, rejecting traversal ('..'). */
export function ownPaths(paths: string[] | null | undefined, sellerId: string): string[] {
  return (paths ?? []).filter((p) => p.startsWith(`${sellerId}/`) && !p.includes('..'))
}
