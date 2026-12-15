import { createClient } from '@supabase/supabase-js'

/** Supabase session cookie for a demo account, so request tests can act as that user. */
export async function demoCookie(account: string): Promise<string> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!
  const { data, error } = await createClient(url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!)
    .auth.signInWithPassword({ email: `${account}@demo.uke`, password: 'Demo@12345' })
  if (error) throw error
  const ref = new URL(url).hostname.split('.')[0]
  return `sb-${ref}-auth-token=base64-${Buffer.from(JSON.stringify(data.session)).toString('base64url')}`
}
