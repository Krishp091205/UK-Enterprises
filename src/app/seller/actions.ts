'use server'

import { requireRole } from '@/lib/auth'
import { parseNewStone } from '@/lib/sellerStone'
import { createClient } from '@/lib/supabase/server'

export async function createStone(form: FormData): Promise<{ ok: true } | { error: string }> {
  const profile = await requireRole('seller')
  const parsed = parseNewStone((k) => form.get(k), (k) => form.getAll(k), profile.id)
  if ('error' in parsed) return parsed
  const supabase = await createClient()
  const checks: [string, string][] = [
    ...parsed.value.photos.map((p): [string, string] => ['stone-photos', p]),
    ...(parsed.value.certificate_path ? [['certificates', parsed.value.certificate_path] as [string, string]] : []),
  ]
  for (const [bucket, path] of checks) {
    const { data } = await supabase.storage.from(bucket).exists(path)
    if (!data) return { error: 'Upload not found — please try again' }
  }
  // Status is forced to pending_check by a DB trigger; RLS limits inserts to approved sellers.
  const { error } = await supabase.from('stones').insert({ ...parsed.value, seller_id: profile.id })
  if (error) return { error: 'The stone could not be saved. Check the details and try again.' }
  return { ok: true }
}
