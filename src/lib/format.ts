export const COMMISSION_RATE = 0.05

const inr = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 })

export function formatINR(n: number | null): string {
  if (n === null) return 'Price on request'
  return `₹${inr.format(n)}`
}

export function commission(amountInr: number): number {
  return Math.round(amountInr * COMMISSION_RATE)
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** True for a well-formed id; anything else is "not found" without asking the database. */
export function isUuid(s: string): boolean {
  return UUID.test(s)
}
