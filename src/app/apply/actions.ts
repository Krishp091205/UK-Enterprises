'use server'

import { createClient } from '@/lib/supabase/server'
import { parseApplication, submitApplicationCore } from '@/lib/collectors'

export async function submitApplication(form: FormData): Promise<{ ok: true } | { error: string }> {
  const parsed = parseApplication((k) => form.get(k))
  if ('error' in parsed) return parsed
  return submitApplicationCore(await createClient(), parsed.value)
}
