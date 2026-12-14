export const COMMISSION_RATE = 0.05

const inr = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 })

export function formatINR(n: number | null): string {
  if (n === null) return 'Price on request'
  return `₹${inr.format(n)}`
}

export function commission(amountInr: number): number {
  return Math.round(amountInr * COMMISSION_RATE)
}
