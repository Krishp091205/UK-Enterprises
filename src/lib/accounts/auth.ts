import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

export type Role = 'buyer' | 'seller' | 'admin'
export type Profile = {
  id: string
  role: Role
  buyer_tier: 'open' | 'collector' | null
  seller_kind: 'open' | 'private' | null
  full_name: string | null
  business_name: string | null
  status: 'pending' | 'approved' | 'rejected'
}

/** Where a signed-in user belongs. */
export function homeFor(p: Pick<Profile, 'role' | 'status'>): string {
  if (p.status !== 'approved') return '/pending'
  if (p.role === 'admin') return '/admin'
  if (p.role === 'seller') return '/seller'
  return '/catalogue'
}

// failed: the profile read hit a fault (database down or slow), which must not be mistaken for a missing profile.
export async function loadProfile() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { supabase, user, profile: null, failed: false }
  const { data, error } = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle()
  return { supabase, user, profile: (data as Profile | null) ?? null, failed: error !== null }
}

export async function getProfile(): Promise<Profile | null> {
  return (await loadProfile()).profile
}

export async function requireRole(
  role: Role | Role[],
  opts?: { tier?: 'collector' },
): Promise<Profile> {
  const { supabase, user, profile, failed } = await loadProfile()
  // Show the error page and keep them signed in; signing out here logged people out everywhere on a passing fault.
  if (failed) throw new Error('Could not load the account')
  if (!profile) {
    if (user) {
      await supabase.auth.signOut({ scope: 'local' })
      redirect('/login?error=setup_incomplete')
    }
    redirect('/login')
  }
  const roles = Array.isArray(role) ? role : [role]
  if (profile.status !== 'approved') redirect('/pending')
  if (!roles.includes(profile.role)) redirect(homeFor(profile))
  if (opts?.tier === 'collector' && profile.buyer_tier !== 'collector') redirect(homeFor(profile))
  return profile
}
