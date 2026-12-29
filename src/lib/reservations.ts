import 'server-only'
import { createAdminClient } from '@/lib/supabase/admin'

/** How long a buyer's reservation holds a stone. Change this one number to change the limit everywhere. */
export const RESERVATION_HOURS = 24

/** When a reservation made at createdAt stops holding the stone, in India time, e.g. "17 Dec, 9:40 am". */
export function heldUntil(createdAt: string | null | undefined): string {
  const start = new Date(createdAt ?? '').getTime()
  // A missing or broken time would print "Invalid Date"; say the plain rule instead.
  if (Number.isNaN(start)) return `${RESERVATION_HOURS} hours from the request`
  return new Date(start + RESERVATION_HOURS * 3600_000)
    .toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
}

let lastRun = 0

/** Puts stones whose reservation has run out back on sale. Runs at most once a minute per server, unless force is set. */
export async function releaseExpiredReservations(opts?: { force?: boolean }): Promise<void> {
  if (!opts?.force && Date.now() - lastRun < 60_000) return
  lastRun = Date.now()
  try {
    const { error } = await createAdminClient().rpc('release_expired_reservations', { p_hours: RESERVATION_HOURS })
    if (error) throw error
  } catch (e) {
    // shortcut: an expired hold lasts until the next page load when this fails (database fault, no service key); move to a scheduled job if that matters.
    console.error('releasing expired reservations failed', e)
  }
}
