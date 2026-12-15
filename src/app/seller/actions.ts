'use server'

import { revalidatePath } from 'next/cache'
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

/** Remove the seller's own pending or rejected listing and its files. RLS refuses anything else. */
export async function removeStone(id: string): Promise<{ ok: true } | { error: string }> {
  await requireRole('seller')
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id)) return { error: 'Invalid request.' }
  const supabase = await createClient()
  const { data, error } = await supabase.from('stones').delete().eq('id', id)
    .in('status', ['pending_check', 'rejected']).select('photos,certificate_path')
  if (error || !data?.length) return { error: 'Only listings waiting for a check or rejected can be removed.' }
  const { photos, certificate_path } = data[0] as { photos: string[] | null; certificate_path: string | null }
  // Best effort: a leftover file is harmless and the listing is already gone.
  if (photos?.length) await supabase.storage.from('stone-photos').remove(photos)
  if (certificate_path) await supabase.storage.from('certificates').remove([certificate_path])
  revalidatePath('/seller')
  return { ok: true }
}
