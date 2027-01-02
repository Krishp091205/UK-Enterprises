'use server'

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { loadProfile, homeFor } from '@/lib/accounts/auth'
import { loginAllowed, clearLoginTries, signupAllowed } from '@/lib/security/loginLimit'
import { DEMO_ACCOUNTS, demoEnabled, type DemoKey } from '@/lib/accounts/demo'
import { loginErrorKey, signupErrorKey, type MessageKey } from '@/lib/accounts/messages'

const back = (path: string, error: MessageKey) => redirect(`${path}?error=${error}`)
const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim()

async function signInAndGo(email: string, password: string) {
  if (!(await loginAllowed(email))) back('/login', 'too_many')
  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) back('/login', loginErrorKey(error.code))
  await clearLoginTries(email) // correct password: free this email's count so the real user isn't locked out
  const { profile, failed } = await loadProfile()
  // A passing fault reading the profile shows the error page and keeps the sign-in, not a trip home as if no profile existed.
  if (failed) throw new Error('Could not load the account')
  if (!profile) {
    // Signed in with no profile row: sign out on this device only and say so, instead of landing home still signed in.
    await supabase.auth.signOut({ scope: 'local' })
    return back('/login', 'setup_incomplete')
  }
  redirect(homeFor(profile))
}

export async function signIn(formData: FormData) {
  await signInAndGo(str(formData, 'email'), String(formData.get('password') ?? ''))
}

export async function signInDemo(formData: FormData) {
  const key = str(formData, 'account') as DemoKey
  if (!demoEnabled() || !Object.hasOwn(DEMO_ACCOUNTS, key)) back('/login', 'demo_off')
  const { email, password } = DEMO_ACCOUNTS[key]
  await signInAndGo(email, password)
}

export async function signUp(formData: FormData) {
  const role = str(formData, 'role') === 'seller' ? 'seller' : 'buyer'
  const password = String(formData.get('password') ?? '')
  const email = str(formData, 'email')
  const fullName = str(formData, 'full_name')
  const businessName = str(formData, 'business_name')
  if (password.length < 8 || password.length > 72) back('/signup', 'password_length')
  if (!email || email.length > 200) back('/signup', 'bad_email')
  if (!fullName || fullName.length > 200) back('/signup', 'bad_name')
  if (businessName.length > 200) back('/signup', 'bad_business')
  if (!(await signupAllowed())) back('/signup', 'too_many')
  const supabase = await createClient()
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { role, full_name: fullName, business_name: businessName } },
  })
  if (error) back('/signup', signupErrorKey(error.code))
  if (!data.session) {
    // Waiting on email confirmation: drop any account still signed in on this device, so the login page doesn't show them.
    await supabase.auth.signOut({ scope: 'local' })
    redirect('/login?notice=check_email')
  }
  redirect(role === 'seller' ? '/pending' : '/catalogue')
}

export async function signOut() {
  const supabase = await createClient()
  // This device only: the default signs the account out everywhere, which kicks every other visitor off a shared demo account.
  await supabase.auth.signOut({ scope: 'local' })
  redirect('/')
}
