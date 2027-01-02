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

/** False once this address has made too many sign-in tries in 15 minutes: 10 for one email, 30 in all; and
 *  once one email has had 50 tries from every address together, so guesses spread over many connections are
 *  capped too (attack check 21 Dec). */
export async function loginAllowed(email: string): Promise<boolean> {
  const ip = await visitorIp()
  const e = email.toLowerCase()
  return underLimits('sign-in', [[`${ip}|${e}`, 10], [ip, 30], [`password|${e}`, 50]])
}

/** False once this address has tried 10 sign-ups in 15 minutes (room for a shared college or office network). */
export async function signupAllowed(): Promise<boolean> {
  return underLimits('sign-up', [[`signup|${await visitorIp()}`, 10]])
}

/** False once this address has sent 5 seller applications in 15 minutes. */
export async function applyAllowed(): Promise<boolean> {
  return underLimits('application', [[`apply|${await visitorIp()}`, 5]])
}

/** After a correct password, drop this email's recent sign-in tries: the per-email key and the
 *  address-plus-email key, so a real user's own logins don't count toward the lockout and a flood of failed
 *  guesses aimed at their email is released once they sign in. The bare address total is left alone, so it still
 *  caps guesses spread across many emails from one address. A no-op if the count store can't be reached. */
export async function clearLoginTries(email: string): Promise<void> {
  try {
    const ip = await visitorIp()
    const e = email.toLowerCase()
    await createAdminClient().rpc('clear_login_tries', { p_keys: [hash(`${ip}|${e}`), hash(`password|${e}`)] })
  } catch (err) {
    console.error('clear sign-in tries failed', err)
  }
}

/** For the 6-digit login codes: the sign-in limits above, plus 20 tries in 15 minutes for one email from every
 *  address together, so guesses spread over many connections are capped too (security review 18 Dec, item 3).
 *  Asking for a code and entering one share the count. */
export async function codeAllowed(email: string): Promise<boolean> {
  const ip = await visitorIp()
  const e = email.toLowerCase()
  return underLimits('login code', [[`${ip}|${e}`, 10], [ip, 30], [`code|${e}`, 20]])
}
