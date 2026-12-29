import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { botBlock } from '@/lib/security/bots'
import { timedFetch } from '@/lib/supabase/timedFetch'

// Next.js 16 renamed middleware to proxy. Refreshes the Supabase session cookie.
export async function proxy(request: NextRequest) {
  // Turned away before any sign-in check, so scanners cost the database nothing.
  const blocked = botBlock(request.nextUrl.pathname, request.headers.get('user-agent'))
  if (blocked) return new NextResponse(null, { status: blocked })
  let response = NextResponse.next({ request })
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      global: { fetch: timedFetch },
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(list, headers) {
          list.forEach(({ name, value }) => request.cookies.set(name, value))
          response = NextResponse.next({ request })
          list.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
          Object.entries(headers ?? {}).forEach(([k, v]) => response.headers.set(k, v))
        },
      },
    },
  )
  await supabase.auth.getUser()
  return response
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
}
