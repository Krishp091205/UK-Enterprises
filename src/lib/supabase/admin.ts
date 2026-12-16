import 'server-only'
import { createClient } from '@supabase/supabase-js'
import { timedFetch } from './timedFetch'

// Service-role client. Server-side only; bypasses RLS. No read retries, as in server.ts.
export function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false }, db: { retry: false }, global: { fetch: timedFetch } },
  )
}
