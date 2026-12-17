import 'server-only'
import { after } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createAdminClient } from '@/lib/supabase/admin'
import { siteUrl } from '@/lib/collectors'
import { RESERVATION_HOURS, heldUntil } from '@/lib/reservations'
import * as T from './alertTemplates'
import { emailOn, sendEmail } from './send'

/**
 * Runs an alert after the response has gone back, so the person never waits on email.
 * Does nothing (not even a database read) while EMAIL_PROVIDER is off.
 */
export function later(job: () => Promise<unknown>): void {
  if (!emailOn()) return
  const run = () => job().catch((e) => console.error('email alert failed', e instanceof Error ? e.message : e))
  try {
    after(run)
  } catch {
    void run() // outside a request (scripts, tests)
  }
}

/** Login codes go in alerts unless EMAIL_LOGIN_CODES=off. */
const codesOn = () => (process.env.EMAIL_LOGIN_CODES ?? '').trim().toLowerCase() !== 'off'

/**
 * A fresh one-time login code for this account, made without Supabase sending its own email.
 * Only for confirmed accounts: an unconfirmed one must finish its own invite or confirmation first.
 */
export async function loginCode(db: SupabaseClient, email: string, confirmed: boolean): Promise<string | null> {
  if (!codesOn() || !confirmed) return null
  try {
    const { data, error } = await db.auth.admin.generateLink({ type: 'magiclink', email })
    if (error) throw error
    return data.properties?.email_otp ?? null
  } catch (e) {
    console.error('making a login code failed', e instanceof Error ? e.message : e)
    return null // the email still goes, with the username and no code
  }
}

/**
 * Email, name and (with withCode) a login code for an account.
 * A new code replaces any earlier unused one for that account, so only make one for an email that shows it.
 */
export async function reader(db: SupabaseClient, userId: string, withCode = true): Promise<T.Reader | null> {
  const [{ data: u }, { data: p }] = await Promise.all([
    db.auth.admin.getUserById(userId),
    db.from('profiles').select('full_name').eq('id', userId).maybeSingle(),
  ])
  const email = u?.user?.email
  if (!email) return null
  return { email, name: p?.full_name ?? null, code: withCode ? await loginCode(db, email, !!u.user?.email_confirmed_at) : null }
}

/** Approved admins, at most 10. */
async function adminIds(db: SupabaseClient): Promise<string[]> {
  const { data } = await db.from('profiles').select('id').eq('role', 'admin').eq('status', 'approved').limit(10)
  return (data ?? []).map((r) => r.id as string)
}

async function sendTo(db: SupabaseClient, ids: string[], make: (r: T.Reader) => T.Email): Promise<number> {
  const sent = await Promise.all(ids.filter(Boolean).map(async (id) => {
    const r = await reader(db, id)
    return r ? sendEmail(r.email, make(r)) : false
  }))
  return sent.filter(Boolean).length
}

type StoneRow = { title: string; carat: number | null; price_inr: number | null; seller_id: string }
const stoneOf = (s: StoneRow): T.Stone => ({ title: s.title, carat: s.carat, priceInr: s.price_inr })

async function loadEnquiry(db: SupabaseClient, enquiryId: string) {
  const { data: e } = await db.from('enquiries')
    .select('id,kind,message,admin_reply,buyer_id,created_at,stone:stones(title,carat,price_inr,seller_id)')
    .eq('id', enquiryId).maybeSingle()
  if (!e?.stone) return null
  return { ...e, stone: e.stone as unknown as StoneRow }
}

/** A buyer sent an enquiry or reserved: admins and the seller hear about it; a reservation also gets the buyer a receipt. */
export async function notifyNewEnquiry(enquiryId: string, db: SupabaseClient = createAdminClient()): Promise<number> {
  const e = await loadEnquiry(db, enquiryId)
  if (!e) return 0
  const kind = e.kind === 'reservation' ? 'reservation' : 'enquiry'
  const stone = stoneOf(e.stone)
  const site = siteUrl()
  // The buyer's code is only made when the buyer gets an email (a reservation receipt).
  const buyer = await reader(db, e.buyer_id, kind === 'reservation')
  const buyerName = buyer?.name || 'A buyer'
  const admins = await adminIds(db)
  // One email per person: an admin who is also the seller gets the admin email only.
  const seller = admins.includes(e.stone.seller_id) ? [] : [e.stone.seller_id]
  const counts = await Promise.all([
    sendTo(db, admins, (r) => T.adminNewEnquiry({
      siteUrl: site, reader: r, kind, stone, buyerName, buyerEmail: buyer?.email ?? 'unknown', message: e.message,
    })),
    sendTo(db, seller, (r) => T.sellerNewEnquiry({ siteUrl: site, reader: r, kind, stone })),
    kind === 'reservation' && buyer
      ? sendEmail(buyer.email, T.buyerReserved({ siteUrl: site, reader: buyer, stone, heldUntil: heldUntil(e.created_at), hours: RESERVATION_HOURS })).then(Number)
      : 0,
  ])
  return counts.reduce((a, b) => a + b, 0)
}

/** The team replied: the buyer hears it, with the reply in the email. */
export async function notifyReply(enquiryId: string, db: SupabaseClient = createAdminClient()): Promise<number> {
  const e = await loadEnquiry(db, enquiryId)
  if (!e?.admin_reply) return 0
  return sendTo(db, [e.buyer_id], (r) => T.buyerReply({ siteUrl: siteUrl(), reader: r, stone: stoneOf(e.stone), reply: e.admin_reply! }))
}

/** An admin released a reservation: the buyer who held it hears. */
export async function notifyReleased(stoneId: string, db: SupabaseClient = createAdminClient()): Promise<number> {
  const { data: e } = await db.from('enquiries')
    .select('id').eq('stone_id', stoneId).eq('kind', 'reservation').eq('status', 'closed')
    .order('created_at', { ascending: false }).limit(1).maybeSingle()
  if (!e) return 0
  const full = await loadEnquiry(db, e.id)
  if (!full) return 0
  return sendTo(db, [full.buyer_id], (r) => T.buyerReleased({ siteUrl: siteUrl(), reader: r, stone: stoneOf(full.stone) }))
}

/** A collector application came in: admins hear. */
export async function notifyNewApplication(email: string, db: SupabaseClient = createAdminClient()): Promise<number> {
  const { data: a } = await db.from('collector_applications')
    .select('full_name,email,business_name,city').eq('email', email).eq('status', 'pending')
    .order('created_at', { ascending: false }).limit(1).maybeSingle()
  if (!a) return 0
  return sendTo(db, await adminIds(db), (r) => T.adminNewApplication({ siteUrl: siteUrl(), reader: r, applicant: a }))
}
