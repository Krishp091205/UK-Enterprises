import { createHash } from 'node:crypto'
import { headers } from 'next/headers'
import { createAdminClient } from '@/lib/supabase/admin'

const hash = (s: string) => createHash('sha256').update(s).digest('hex')

/** False once this address has made too many sign-in tries in 15 minutes: 10 for one email, 30 in all. */
export async function loginAllowed(email: string): Promise<boolean> {
  const h = await headers()
  // Vercel sets x-forwarded-for itself, so its first entry is the visitor; elsewhere a client could send its own.
  const ip = h.get('x-forwarded-for')?.split(',')[0].trim() || h.get('x-real-ip') || 'unknown'
  try {
    const db = createAdminClient()
    const [one, all] = await Promise.all([
      db.rpc('login_allowed', { p_key: hash(`${ip}|${email.toLowerCase()}`), p_max: 10 }),
      db.rpc('login_allowed', { p_key: hash(ip), p_max: 30 }),
    ])
    if (one.error || all.error) throw one.error ?? all.error
    return one.data !== false && all.data !== false
  } catch (e) {
    // shortcut: lets the sign-in through when the count can't be checked (no service key, database fault); Supabase's own limit still applies. Fail closed if attacks are seen.
    console.error('loginAllowed check failed', e)
    return true
  }
}
