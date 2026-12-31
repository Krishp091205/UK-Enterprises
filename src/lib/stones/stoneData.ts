import 'server-only'
import { createAdminClient } from '@/lib/supabase/admin'
import { ownPaths } from '@/lib/stones/stones'

/** Explicit buyer-safe columns of listed_stones (migrations 0020 and 0021), which has no seller_id, check_note,
 *  certificate_path or report number. */
export const CARD_COLUMNS =
  'id,title,tier,category,nature,carat,clarity,price_inr,photos,status,seller_label,has_certificate,cert_lab'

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
  has_certificate: boolean | null
  cert_lab: string | null
}

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
const OWNER_FOLDER = new RegExp(`^${UUID}/.+`, 'i')

/** True only for a storage key that sits inside a seller's own UUID folder (`<uuid>/<name>`), with no `..`.
 *  Storage RLS and ownPaths already enforce this shape at the data layer; the service-role signers below use
 *  this so that even a future caller which skips those cannot have the service role sign an object outside the
 *  per-seller layout (an absolute path, a traversal, or a bare bucket key). */
export function isOwnerFolderPath(path: unknown): path is string {
  return typeof path === 'string' && !path.includes('..') && OWNER_FOLDER.test(path)
}

/** Signs photo paths with the service role. Call only with paths RLS already let the user read; this also refuses
 *  any path not inside a seller's own folder, so the service role never signs an out-of-layout key. */
export async function signPhotos(paths: string[], expiresIn = 600): Promise<Map<string, string>> {
  const out = new Map<string, string>()
  const safe = paths.filter(isOwnerFolderPath)
  if (safe.length === 0) return out
  try {
    const { data } = await createAdminClient().storage.from('stone-photos').createSignedUrls(safe, expiresIn)
    for (const row of data ?? []) if (row.path && row.signedUrl) out.set(row.path, row.signedUrl)
  } catch (e) {
    // Photos are optional: a missing setting or storage fault shows the page without them, not an error page.
    console.error('signPhotos failed', e)
  }
  return out
}

/** Signs one certificate path with the service role, or null if signing fails (same reason as signPhotos) or the
 *  path is not inside a seller's own folder. */
export async function signCertificate(path: string, expiresIn: number): Promise<string | null> {
  if (!isOwnerFolderPath(path)) return null
  try {
    const { data } = await createAdminClient().storage.from('certificates').createSignedUrl(path, expiresIn)
    return data?.signedUrl ?? null
  } catch (e) {
    console.error('signCertificate failed', e)
    return null
  }
}

/** A stone's certificate file and report number, read with the service role; null unless the file sits in the
 *  seller's own folder. Call only for a stone listed_stones has just shown this visitor, and only for an approved
 *  account: neither the path nor the number is public (migrations 0020 and 0021). */
export async function certificateOf(stoneId: string): Promise<{ path: string; number: string | null } | null> {
  try {
    const { data } = await createAdminClient().from('stones').select('seller_id,certificate_path,cert_number').eq('id', stoneId).maybeSingle()
    if (!data?.certificate_path) return null
    const path = ownPaths([data.certificate_path], data.seller_id)[0]
    return path ? { path, number: data.cert_number ?? null } : null
  } catch (e) {
    console.error('certificateOf failed', e)
    return null
  }
}

export { ownPaths }
