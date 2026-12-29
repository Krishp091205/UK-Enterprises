export const DEMO_PASSWORD = 'Demo@12345'

export const DEMO_ACCOUNTS = {
  buyer: { label: 'Buyer', email: 'buyer@demo.uke', password: DEMO_PASSWORD },
  collector: { label: 'Collector', email: 'collector@demo.uke', password: DEMO_PASSWORD },
  seller: { label: 'Seller', email: 'seller@demo.uke', password: DEMO_PASSWORD },
  admin: { label: 'Admin', email: 'admin@demo.uke', password: DEMO_PASSWORD },
} as const

export type DemoKey = keyof typeof DEMO_ACCOUNTS
// Never on Vercel production: the demo logins (admin included) share a public password.
export const demoEnabled = () =>
  process.env.NEXT_PUBLIC_DEMO_MODE === 'true' && process.env.VERCEL_ENV !== 'production'
