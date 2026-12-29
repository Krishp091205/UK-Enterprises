export const COMMISSION_RATE = 0.05

const inr = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 })

export function formatINR(n: number | null | undefined): string {
  // A missing or broken amount (undefined, NaN, Infinity) reads as no price, never "₹NaN".
  if (n === null || n === undefined || !Number.isFinite(n)) return 'Price on request'
  return `₹${inr.format(n)}`
}

const istDate = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric' })

/** A date as the admin reads it, always in Indian time; the server itself runs in UTC. */
export function formatDateIST(iso: string | null | undefined): string {
  const d = new Date(iso ?? '') // new Date(null) would be 1 January 1970
  return Number.isNaN(d.getTime()) ? '' : istDate.format(d)
}

export function commission(amountInr: number): number {
  return Math.round(amountInr * COMMISSION_RATE)
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** True for a well-formed id; anything else is "not found" without asking the database. */
export function isUuid(s: unknown): s is string {
  return typeof s === 'string' && UUID.test(s)
}
