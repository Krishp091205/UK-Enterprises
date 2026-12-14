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
  const { data } = await createAdminClient().storage.from('stone-photos').createSignedUrls(paths, expiresIn)
  for (const row of data ?? []) if (row.path && row.signedUrl) out.set(row.path, row.signedUrl)
  return out
}

/** Keeps only paths inside the stone's seller folder (defence in depth against path hijack). */
export function ownPaths(paths: string[] | null | undefined, sellerId: string): string[] {
  return (paths ?? []).filter((p) => p.startsWith(`${sellerId}/`))
}
