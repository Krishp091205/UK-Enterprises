import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { connection } from 'next/server'
import { timedFetch } from './timedFetch'

export async function createClient() {
  await connection() // per-request: the auth client reads the clock, which prerendering refuses
  const cookieStore = await cookies()
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      // No automatic retries: with the database down, each read waited Retry-After (32 s) three times, so pages hung ~96 s.
      db: { retry: false },
      global: { fetch: timedFetch },
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll(list) {
          try {
            list.forEach(({ name, value, options }) => cookieStore.set(name, value, options))
          } catch {
            // Called from a Server Component; the proxy refreshes the session instead.
          }
        },
      },
    },
  )
}
