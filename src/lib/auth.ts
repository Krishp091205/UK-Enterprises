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

export async function getProfile(): Promise<Profile | null> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const { data } = await supabase.from('profiles').select('*').eq('id', user.id).single()
  return (data as Profile | null) ?? null
}

export async function requireRole(
  role: Role | Role[],
  opts?: { tier?: 'collector' },
): Promise<Profile> {
  const profile = await getProfile()
  if (!profile) {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (user) {
      await supabase.auth.signOut()
      redirect('/login?error=' + encodeURIComponent('Account setup incomplete — please sign up again.'))
    }
    redirect('/login')
  }
  const roles = Array.isArray(role) ? role : [role]
  if (profile.status !== 'approved') redirect('/pending')
  if (!roles.includes(profile.role)) redirect(homeFor(profile))
  if (opts?.tier === 'collector' && profile.buyer_tier !== 'collector') redirect(homeFor(profile))
  return profile
}
