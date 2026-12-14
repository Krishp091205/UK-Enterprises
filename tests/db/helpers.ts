import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'

function loadEnv(): Record<string, string> {
  const out: Record<string, string> = {}
  try {
    for (const line of readFileSync('.env.local', 'utf8').split(/\r?\n/)) {
      const m = line.match(/^([A-Z0-9_]+)=(.*)$/)
      if (m) out[m[1]] = m[2].trim().replace(/^"|"$/g, '')
    }
  } catch {}
  return { ...out, ...(process.env as Record<string, string>) }
}

const env = loadEnv()
export const URL = env.NEXT_PUBLIC_SUPABASE_URL
const ANON = env.NEXT_PUBLIC_SUPABASE_ANON_KEY
const SERVICE = env.SUPABASE_SERVICE_ROLE_KEY

export type Role = 'anon' | 'open_buyer' | 'collector' | 'seller' | 'admin'

const opts = { auth: { persistSession: false, autoRefreshToken: false } }
export const service = (): SupabaseClient => createClient(URL, SERVICE, opts)

export async function asUser(role: Role): Promise<SupabaseClient> {
  if (role === 'anon') return createClient(URL, ANON, opts)
  const admin = service()
  const email = `${role}-${randomUUID()}@test.local`
  const password = 'Test-pass-123!'
  const meta = role === 'seller' ? { role: 'seller' } : { role: 'buyer' }
  const { data, error } = await admin.auth.admin.createUser({
    email, password, email_confirm: true, user_metadata: { ...meta, full_name: role },
  })
  if (error) throw error
  const id = data.user.id
  const patch =
    role === 'collector' ? { buyer_tier: 'collector' }
    : role === 'seller' ? { status: 'approved' }
    : role === 'admin' ? { role: 'admin', buyer_tier: null, status: 'approved' }
    : null
  if (patch) {
    const { error: e } = await admin.from('profiles').update(patch).eq('id', id)
    if (e) throw e
  }
  const c = createClient(URL, ANON, opts)
  const { error: se } = await c.auth.signInWithPassword({ email, password })
  if (se) throw se
  return c
}

export async function userId(c: SupabaseClient): Promise<string> {
  const { data } = await c.auth.getUser()
  return data.user!.id
}

/** A freshly signed-up seller, left in the default pending state. */
export async function pendingSeller(): Promise<SupabaseClient> {
  const email = `pending-${randomUUID()}@test.local`
  const password = 'Test-pass-123!'
  const { error } = await service().auth.admin.createUser({
    email, password, email_confirm: true, user_metadata: { role: 'seller' },
  })
  if (error) throw error
  const c = createClient(URL, ANON, opts)
  const { error: se } = await c.auth.signInWithPassword({ email, password })
  if (se) throw se
  return c
}
