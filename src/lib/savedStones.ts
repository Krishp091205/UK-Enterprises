import type { SupabaseClient } from '@supabase/supabase-js'

/** Most stones one buyer can keep saved (the saved_stones_limit trigger in migration 0022 enforces it). */
export const MAX_SAVED = 200

type Result = { ok: true } | { error: string }

/** Saves or unsaves one stone for the signed-in buyer. `db` is the buyer's own client: RLS is the gate. */
export async function saveStoneCore(db: SupabaseClient, buyerId: string, stoneId: string, save: boolean): Promise<Result> {
  if (!save) {
    const { error } = await db.from('saved_stones').delete().eq('buyer_id', buyerId).eq('stone_id', stoneId)
    return error ? { error: 'The stone could not be removed from your saved list. Please try again.' } : { ok: true }
  }
  const { error } = await db.from('saved_stones').insert({ buyer_id: buyerId, stone_id: stoneId })
  if (!error || error.code === '23505') return { ok: true } // already saved counts as saved
  if (error.message.includes('saved stones limit')) return { error: `You can keep up to ${MAX_SAVED} saved stones. Remove some first.` }
  // 42501: RLS refused, for example a stone that is no longer listed or not open to this buyer.
  if (error.code === '42501') return { error: 'This stone can no longer be saved.' }
  return { error: 'The stone could not be saved. Please try again.' }
}
