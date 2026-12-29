'use server'

import { revalidatePath } from 'next/cache'
import { requireRole } from '@/lib/accounts/auth'
import { parseNewStone, type NewStone } from '@/lib/stones/sellerStone'
import { createClient } from '@/lib/supabase/server'
import { looksLikePdf } from '@/lib/stones/certificates'

const UUID = /^[0-9a-f-]{36}$/i
const EDITABLE = ['pending_check', 'rejected']

type Supabase = Awaited<ReturnType<typeof createClient>>
type Result = { ok: true } | { error: string }

async function uploadsExist(supabase: Supabase, v: NewStone): Promise<boolean> {
  const checks: [string, string][] = [
    ...v.photos.map((p): [string, string] => ['stone-photos', p]),
    ...(v.certificate_path ? [['certificates', v.certificate_path] as [string, string]] : []),
  ]
  for (const [bucket, path] of checks) {
    const { data } = await supabase.storage.from(bucket).exists(path)
    if (!data) return false
  }
  return true
}

/** The storage bucket trusts the type the browser names, so read the first bytes: a renamed file is not a PDF. */
async function certificateIsPdf(supabase: Supabase, path: string | null): Promise<boolean> {
  if (!path) return true
  try {
    const { data } = await supabase.storage.from('certificates').createSignedUrl(path, 60)
    if (!data?.signedUrl) return false
    const res = await fetch(data.signedUrl, { headers: { Range: 'bytes=0-4' }, signal: AbortSignal.timeout(10_000) })
    if (!res.ok) return false
    return looksLikePdf(new Uint8Array(await res.arrayBuffer()))
  } catch {
    return false
  }
}

const NOT_PDF = { error: 'The certificate file is not a PDF. Upload the PDF again.' } as const

export async function createStone(form: FormData): Promise<Result> {
  const profile = await requireRole('seller')
  const parsed = parseNewStone((k) => form.get(k), (k) => form.getAll(k), profile.id)
  if ('error' in parsed) return parsed
  const supabase = await createClient()
  if (!(await uploadsExist(supabase, parsed.value))) return { error: 'Upload not found — please try again' }
  if (!(await certificateIsPdf(supabase, parsed.value.certificate_path))) return NOT_PDF
  // Status is forced to pending_check by a DB trigger; RLS limits inserts to approved sellers.
  const { error } = await supabase.from('stones').insert({ ...parsed.value, seller_id: profile.id })
  if (error?.message.includes('listing rate limit')) return { error: 'You have added 40 listings in the last hour. Wait a while, then add the rest.' }
  if (error) return { error: 'The stone could not be saved. Check the details and try again.' }
  return { ok: true }
}

/** Edit the seller's own pending or rejected listing. Editing a rejected one sends it back for a check (DB trigger). */
export async function updateStone(id: string, form: FormData): Promise<Result> {
  const profile = await requireRole('seller')
  if (typeof id !== 'string' || !UUID.test(id)) return { error: 'Invalid request.' }
  const parsed = parseNewStone((k) => form.get(k), (k) => form.getAll(k), profile.id)
  if ('error' in parsed) return parsed
  const supabase = await createClient()
  const { data: old } = await supabase.from('stones').select('photos,certificate_path')
    .eq('id', id).eq('seller_id', profile.id).in('status', EDITABLE).maybeSingle()
  if (!old) return { error: 'Only listings waiting for a check or rejected can be edited.' }
  if (!(await uploadsExist(supabase, parsed.value))) return { error: 'Upload not found — please try again' }
  if (old.certificate_path !== parsed.value.certificate_path && !(await certificateIsPdf(supabase, parsed.value.certificate_path))) return NOT_PDF
  // RLS limits updates to the seller's own pending or rejected stones; the trigger blocks status changes.
  const { data, error } = await supabase.from('stones').update(parsed.value).eq('id', id).in('status', EDITABLE).select('id')
  if (error || !data?.length) return { error: 'The stone could not be saved. Check the details and try again.' }
  // Best effort: drop files the listing no longer uses.
  const unusedPhotos = ((old.photos as string[] | null) ?? []).filter((p) => !parsed.value.photos.includes(p))
  if (unusedPhotos.length) await supabase.storage.from('stone-photos').remove(unusedPhotos)
  if (old.certificate_path && old.certificate_path !== parsed.value.certificate_path) {
    await supabase.storage.from('certificates').remove([old.certificate_path])
  }
  revalidatePath('/seller')
  return { ok: true }
}

/** Remove the seller's own pending or rejected listing and its files. RLS refuses anything else. */
export async function removeStone(id: string): Promise<Result> {
  await requireRole('seller')
  if (typeof id !== 'string' || !UUID.test(id)) return { error: 'Invalid request.' }
  const supabase = await createClient()
  const { data, error } = await supabase.from('stones').delete().eq('id', id)
    .in('status', EDITABLE).select('photos,certificate_path')
  if (error || !data?.length) return { error: 'Only listings waiting for a check or rejected can be removed.' }
  const { photos, certificate_path } = data[0] as { photos: string[] | null; certificate_path: string | null }
  // Best effort: a leftover file is harmless and the listing is already gone.
  if (photos?.length) await supabase.storage.from('stone-photos').remove(photos)
  if (certificate_path) await supabase.storage.from('certificates').remove([certificate_path])
  revalidatePath('/seller')
  return { ok: true }
}
