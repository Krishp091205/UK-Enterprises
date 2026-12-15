'use server'

import { createClient } from '@/lib/supabase/server'
import { parseApplication, submitApplicationCore } from '@/lib/collectors'

export async function submitApplication(form: FormData): Promise<{ ok: true } | { error: string }> {
  // Honeypot: people never see this field, so a filled one means a bot. Report ok and store nothing.
  if (String(form.get('website') ?? '')) return { ok: true }
  const parsed = parseApplication((k) => form.get(k))
  if ('error' in parsed) return parsed
  return submitApplicationCore(await createClient(), parsed.value)
}
