import 'server-only'
import { createAdminClient } from '@/lib/supabase/admin'

/** Explicit buyer-safe columns. Never add seller_id or check_note here. */
export const CARD_COLUMNS =
  'id,title,tier,category,nature,carat,clarity,price_inr,photos,status,seller_label'

export type StoneCard = {
  id: string
  title: string
  tier: 'open' | 'collector'
  category: string
  nature: string
  carat: number
  clarity: string | null
  price_inr: number | null
  photos: string[] | null
  status: 'verified' | 'reserved' | string
  seller_label: string
}

/** Signs photo paths with the service role. Call only with paths RLS already let the user read. */
export async function signPhotos(paths: string[], expiresIn = 600): Promise<Map<string, string>> {
  const out = new Map<string, string>()
  if (paths.length === 0) return out
  try {
    const { data } = await createAdminClient().storage.from('stone-photos').createSignedUrls(paths, expiresIn)
    for (const row of data ?? []) if (row.path && row.signedUrl) out.set(row.path, row.signedUrl)
  } catch (e) {
    // Photos are optional: a missing setting or storage fault shows the page without them, not an error page.
    console.error('signPhotos failed', e)
  }
  return out
}

/** Signs one certificate path with the service role, or null if signing fails (same reason as signPhotos). */
export async function signCertificate(path: string, expiresIn: number): Promise<string | null> {
  try {
    const { data } = await createAdminClient().storage.from('certificates').createSignedUrl(path, expiresIn)
    return data?.signedUrl ?? null
  } catch (e) {
    console.error('signCertificate failed', e)
    return null
  }
}

export { ownPaths } from '@/lib/stones'
