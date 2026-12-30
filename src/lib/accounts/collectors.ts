import type { SupabaseClient } from '@supabase/supabase-js'

export type ApplicationInput = {
  full_name: string
  email: string
  phone: string
  business_name: string
  city: string
  note: string | null
}
type Result = { ok: true } | { error: string }

const LIMIT = 200
const NOTE_LIMIT = 1000
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Validate and normalise an application. Trust boundary: runs before any insert. */
export function parseApplication(get: (k: string) => unknown): { value: ApplicationInput } | { error: string } {
  const s = (k: string) => String(get(k) ?? '').trim()
  const v = {
    full_name: s('full_name'),
    email: s('email').toLowerCase(),
    phone: s('phone'),
    business_name: s('business_name'),
    city: s('city'),
    note: s('note'),
  }
  if (!v.full_name) return { error: 'Full name is required.' }
  if (!v.email) return { error: 'Email is required.' }
  if (!EMAIL_RE.test(v.email)) return { error: 'Enter a valid email address.' }
  if (!v.phone) return { error: 'Phone is required.' }
  for (const k of ['full_name', 'email', 'phone', 'business_name', 'city'] as const) {
    if (v[k].length > LIMIT) return { error: `${k.replace('_', ' ')} is too long (max ${LIMIT} characters).` }
  }
  if (v.note.length > NOTE_LIMIT) return { error: `Note is too long (max ${NOTE_LIMIT} characters).` }
  return { value: { ...v, note: v.note || null } }
}

export async function submitApplicationCore(client: SupabaseClient, input: ApplicationInput): Promise<Result> {
  const { error } = await client.from('collector_applications').insert(input)
  if (error?.message.includes('application rate limit')) return { error: 'We are getting a lot of applications right now. Please try again in an hour.' }
  // 23505: this email already has a pending application; report success without revealing that.
  if (error && error.code !== '23505') return { error: 'Could not submit your application. Please try again.' }
  return { ok: true }
}

export async function findUserIdByEmail(admin: SupabaseClient, email: string): Promise<string | null> {
  const { data, error } = await admin.rpc('find_user_id_by_email', { p_email: email })
  if (error) throw error
  return (data as string | null) ?? null
}

export function siteUrl() {
  const u = process.env.NEXT_PUBLIC_SITE_URL
  if (u) return u
  if (process.env.NODE_ENV === 'production') throw new Error('NEXT_PUBLIC_SITE_URL must be set in production')
  return 'http://localhost:3000'
}

async function markProcessed(admin: SupabaseClient, id: string, status: 'approved' | 'rejected'): Promise<Result> {
  const { data, error } = await admin
    .from('collector_applications').update({ status }).eq('id', id).eq('status', 'pending').select('id')
  if (error) return { error: 'Could not update application' }
  return data?.length ? { ok: true } : { error: 'Already processed' }
}

/** Approve an application. `admin` must be a service-role client. */
export async function approveApplicationCore(admin: SupabaseClient, id: string): Promise<Result> {
  const { data: app, error: re } = await admin.from('collector_applications').select('*').eq('id', id).maybeSingle()
  if (re) return { error: 'Could not update application' }
  if (!app) return { error: 'Application not found' }
  if (app.status !== 'pending') return { error: 'Already processed' }

  try {
    const email = String(app.email).trim().toLowerCase()
    let userId = await findUserIdByEmail(admin, email)
    if (userId) {
      const { data: au, error: ae } = await admin.auth.admin.getUserById(userId)
      if (ae || !au?.user) return { error: 'Could not load the existing account' }
      if (!au.user.email_confirmed_at) return { error: 'Existing account email is not confirmed' }
      const { data: prof } = await admin.from('profiles').select('role,status').eq('id', userId).maybeSingle()
      if (prof && prof.role !== 'buyer') return { error: 'This email belongs to a seller or admin account' }
      // A rejected account must not be reinstated and upgraded through the applications screen; reactivate it
      // from Users first if that is intended.
      if (prof?.status === 'rejected') return { error: 'This account was rejected. Reinstate it under Users before approving.' }
    } else {
      const { data, error } = await admin.auth.admin.inviteUserByEmail(email, {
        data: { role: 'buyer', full_name: app.full_name, business_name: app.business_name },
        redirectTo: `${siteUrl()}/set-password`,
      })
      if (error || !data.user) return { error: error?.message ?? 'Could not send invite.' }
      userId = data.user.id
    }
    const { data: updated, error: pe } = await admin
      .from('profiles')
      .update({ buyer_tier: 'collector', status: 'approved' })
      .eq('id', userId)
      .eq('role', 'buyer')
      .select('id')
    if (pe || !updated?.length) return { error: 'Could not upgrade the account' }
    return await markProcessed(admin, id, 'approved')
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Approval failed.' }
  }
}

export async function rejectApplicationCore(admin: SupabaseClient, id: string): Promise<Result> {
  const { data, error } = await admin.from('collector_applications').select('id').eq('id', id).maybeSingle()
  if (error) return { error: 'Could not update application' }
  if (!data) return { error: 'Application not found' }
  return markProcessed(admin, id, 'rejected')
}
