import { createHash } from 'node:crypto'
import { headers } from 'next/headers'
import { createAdminClient } from '@/lib/supabase/admin'

const hash = (s: string) => createHash('sha256').update(s).digest('hex')

async function visitorIp(): Promise<string> {
  const h = await headers()
  // Vercel sets x-forwarded-for itself, so its first entry is the visitor; elsewhere a client could send its own.
  return h.get('x-forwarded-for')?.split(',')[0].trim() || h.get('x-real-ip') || 'unknown'
}

/** True while every [key, max] pair is under its max for the last 15 minutes. Each call counts as one try. */
async function underLimits(what: string, limits: [string, number][]): Promise<boolean> {
  try {
    const db = createAdminClient()
    const rs = await Promise.all(limits.map(([k, max]) => db.rpc('login_allowed', { p_key: hash(k), p_max: max })))
    const err = rs.find((r) => r.error)?.error
    if (err) throw err
    return rs.every((r) => r.data !== false)
  } catch (e) {
    // shortcut: lets the try through when the count can't be checked (no service key, database fault); Supabase's own limit still applies. Fail closed if attacks are seen.
    console.error(`${what} limit check failed`, e)
    return true
  }
}

const signInKeys = (ip: string, email: string) => ({ account: `${ip}|${email.toLowerCase()}`, connection: ip })

/** False once this address has made too many sign-in tries in 15 minutes: 10 for one email, 30 in all. */
export async function loginAllowed(email: string): Promise<boolean> {
  const k = signInKeys(await visitorIp(), email)
  return underLimits('sign-in', [[k.account, 10], [k.connection, 30]])
}

/** After a sign-in worked: clear this account's tries from this address and take this try off the address's count,
 *  so signing in and out of several accounts doesn't lock a device or a shared network out. Never throws. */
export async function loginSucceeded(email: string): Promise<void> {
  try {
    const k = signInKeys(await visitorIp(), email)
    const db = createAdminClient()
    const rs = await Promise.all([
      db.rpc('login_succeeded', { p_key: hash(k.account), p_clear: true }),
      db.rpc('login_succeeded', { p_key: hash(k.connection), p_clear: false }),
    ])
    const err = rs.find((r) => r.error)?.error
    if (err) throw err
  } catch (e) {
    // Only means the try stays counted for 15 minutes (as before migration 0019).
    console.error('sign-in count update failed', e)
  }
}

/** False once this address has tried 10 sign-ups in 15 minutes (room for a shared college or office network). */
export async function signupAllowed(): Promise<boolean> {
  return underLimits('sign-up', [[`signup|${await visitorIp()}`, 10]])
}

/** False once this address has sent 5 seller applications in 15 minutes. */
export async function applyAllowed(): Promise<boolean> {
  return underLimits('application', [[`apply|${await visitorIp()}`, 5]])
}
