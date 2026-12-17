'use server'

import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getProfile, homeFor } from '@/lib/auth'
import { loginAllowed } from '@/lib/loginLimit'
import { cleanCode, codeKind, needsPassword } from '@/lib/loginCode'
import type { MessageKey } from '@/lib/messages'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const COOKIE = 'login_email'
const back = (error: MessageKey, kind = 'email') => redirect(`/login/code?kind=${kind}&error=${error}`)

/** Emails a login code to an existing account. Says the same thing whether or not the account exists. */
export async function requestCode(formData: FormData) {
  const email = String(formData.get('email') ?? '').trim().toLowerCase()
  if (!EMAIL_RE.test(email) || email.length > 200) back('bad_email')
  if (!(await loginAllowed(email))) back('too_many')
  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false } })
  if (error?.code === 'over_email_send_rate_limit' || error?.code === 'over_request_rate_limit') back('too_many')
  // Any other error (most often: no such account) is not shown, so the page doesn't reveal who has an account.
  ;(await cookies()).set(COOKIE, email, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 15 * 60, path: '/login' })
  redirect('/login/code?notice=code_sent')
}

/** Logs in with the email and the code from any of the site's emails. */
export async function verifyCode(formData: FormData) {
  const kind = codeKind(formData.get('kind'))
  const email = String(formData.get('email') ?? '').trim().toLowerCase()
  const token = cleanCode(formData.get('code'))
  if (!EMAIL_RE.test(email) || email.length > 200) back('bad_email', kind)
  if (!token) back('bad_code', kind)
  if (!(await loginAllowed(email))) back('too_many', kind)
  const supabase = await createClient()
  const { error } = await supabase.auth.verifyOtp({ email, token: token!, type: kind })
  if (error) back(error.code === 'over_request_rate_limit' ? 'too_many' : 'bad_code', kind)
  ;(await cookies()).delete({ name: COOKIE, path: '/login' })
  if (needsPassword(kind)) redirect('/set-password')
  const profile = await getProfile()
  redirect(profile ? homeFor(profile) : '/')
}
