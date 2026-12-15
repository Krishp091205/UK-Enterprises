'use server'

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getProfile, homeFor } from '@/lib/auth'
import { DEMO_ACCOUNTS, demoEnabled, type DemoKey } from '@/lib/demo'

const back = (path: string, error: string) => redirect(`${path}?error=${encodeURIComponent(error)}`)
const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim()

async function signInAndGo(email: string, password: string) {
  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) back('/login', 'Email or password is incorrect.')
  const profile = await getProfile()
  redirect(profile ? homeFor(profile) : '/')
}

export async function signIn(formData: FormData) {
  await signInAndGo(str(formData, 'email'), String(formData.get('password') ?? ''))
}

export async function signInDemo(formData: FormData) {
  const key = str(formData, 'account') as DemoKey
  if (!demoEnabled() || !Object.hasOwn(DEMO_ACCOUNTS, key)) back('/login', 'Demo sign-in is not available.')
  const { email, password } = DEMO_ACCOUNTS[key]
  await signInAndGo(email, password)
}

export async function signUp(formData: FormData) {
  const role = str(formData, 'role') === 'seller' ? 'seller' : 'buyer'
  const password = String(formData.get('password') ?? '')
  const email = str(formData, 'email')
  const fullName = str(formData, 'full_name')
  const businessName = str(formData, 'business_name')
  if (password.length < 8 || password.length > 72) back('/signup', 'Password must be 8 to 72 characters.')
  if (!email || email.length > 200) back('/signup', 'Enter a valid email address.')
  if (!fullName || fullName.length > 200) back('/signup', 'Enter your full name (up to 200 characters).')
  if (businessName.length > 200) back('/signup', 'Business name must be up to 200 characters.')
  const supabase = await createClient()
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { role, full_name: fullName, business_name: businessName } },
  })
  if (error) back('/signup', error.message)
  if (!data.session) redirect('/login?notice=' + encodeURIComponent('Check your email to confirm your account, then log in.'))
  redirect(role === 'seller' ? '/pending' : '/catalogue')
}

export async function signOut() {
  const supabase = await createClient()
  // This device only: the default signs the account out everywhere, which kicks every other visitor off a shared demo account.
  await supabase.auth.signOut({ scope: 'local' })
  redirect('/')
}
