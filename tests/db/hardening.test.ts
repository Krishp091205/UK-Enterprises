import { describe, it, expect, beforeAll } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { asUser, service, userId } from './helpers'
import { verifyStoneCore } from '../../src/lib/admin/admin'

// Migration 0027 (attack round, 29 Dec): what a script with the public key could do past the site's own forms.
let seller: SupabaseClient, admin: SupabaseClient, buyer: SupabaseClient, sid: string, bid: string
const OLD = '2020-01-01T00:00:00+00:00', FUTURE = '2090-01-01T00:00:00+00:00'
const spec = { category: 'gem', nature: 'natural', carat: 1 }
const png = () => new Blob([new Uint8Array(10)], { type: 'image/png' })
const isNow = (iso: string) => Math.abs(Date.parse(iso) - Date.now()) < 60_000

async function pending(extra: Record<string, unknown> = {}) {
  const { data, error } = await seller.from('stones').insert({ seller_id: sid, title: 'As checked', ...spec, ...extra }).select('id').single()
  if (error) throw error
  return data.id as string
}
const row = async (id: string) => (await service().from('stones').select('*').eq('id', id).single()).data!

beforeAll(async () => {
  ;[seller, admin, buyer] = await Promise.all([asUser('seller'), asUser('admin'), asUser('open_buyer')])
  ;[sid, bid] = await Promise.all([userId(seller), userId(buyer)])
})

describe('dates come from the database', () => {
  it('a seller cannot choose when a listing was added, on insert or by an edit', async () => {
    const id = await pending({ created_at: FUTURE })
    expect(isNow((await row(id)).created_at)).toBe(true)
    await seller.from('stones').update({ created_at: FUTURE }).eq('id', id)
    expect(isNow((await row(id)).created_at)).toBe(true)
  })

  it('back-dated enquiries still count toward the 20 an hour', async () => {
    const { data } = await service().from('stones')
      .insert(Array.from({ length: 22 }, (_, i) => ({ seller_id: sid, title: `dated ${i}`, status: 'verified', ...spec }))).select('id')
    const rs = await Promise.all(data!.map((s) => buyer.from('enquiries').insert({ stone_id: s.id, buyer_id: bid, message: 'hi', created_at: OLD })))
    expect(rs.filter((r) => !r.error)).toHaveLength(20)
  })

  it('a visitor cannot back-date an application', async () => {
    const email = `dated-${crypto.randomUUID()}@test.local`
    const { error } = await (await asUser('anon')).from('collector_applications')
      .insert({ full_name: 'x', email, phone: '1', business_name: 'x', city: 'x', created_at: OLD })
    expect(error).toBeNull()
    const { data } = await service().from('collector_applications').select('created_at').eq('email', email).single()
    expect(isNow(data!.created_at)).toBe(true)
  })

  it('the server can still set a date (demo data)', async () => {
    const { data } = await service().from('stones').insert({ seller_id: sid, title: 'old', ...spec, created_at: OLD }).select('created_at').single()
    expect(Date.parse(data!.created_at)).toBe(Date.parse(OLD))
  })
})

describe('a verified stone is the one the admin saw', () => {
  it('refuses to verify a stone edited after the admin opened it, then takes the new version', async () => {
    const id = await pending({ price_inr: 1000 })
    const seen = (await row(id)).revision
    await seller.from('stones').update({ title: 'Changed', price_inr: 999999 }).eq('id', id)
    expect(await verifyStoneCore(admin, id, 'open', null, seen)).toHaveProperty('error')
    expect((await row(id)).status).toBe('pending_check')
    expect(await verifyStoneCore(admin, id, 'open', null, (await row(id)).revision)).toEqual({ ok: true })
  })

  it('changing a listing and changing it back still counts as an edit', async () => {
    const id = await pending()
    const seen = (await row(id)).revision
    await seller.from('stones').update({ title: 'Other' }).eq('id', id)
    await seller.from('stones').update({ title: 'As checked' }).eq('id', id)
    expect((await row(id)).revision).toBe(seen + 2)
  })

  it('a seller cannot set the revision', async () => {
    const id = await pending({ revision: 50 })
    expect((await row(id)).revision).toBe(1)
    await seller.from('stones').update({ title: 'v2', revision: 1 }).eq('id', id)
    expect((await row(id)).revision).toBe(2)
  })
})

describe('files behind a listing', () => {
  it('a photo or certificate a listing already names cannot be uploaded later', async () => {
    const photo = `${sid}/${crypto.randomUUID()}.png`, cert = `${sid}/${crypto.randomUUID()}.pdf`
    await pending({ photos: [photo], certificate_path: cert })
    expect((await seller.storage.from('stone-photos').upload(photo, png(), { contentType: 'image/png' })).error).not.toBeNull()
    expect((await seller.storage.from('certificates').upload(cert, new Blob(['%PDF-1.4']), { contentType: 'application/pdf' })).error).not.toBeNull()
  })
})

// Migration 0028 (attack round, 30 Dec): collector_applications gives out only the rights its uses need.
describe('collector application table rights', () => {
  const appRow = () => ({
    full_name: 'Grant Test', email: `grant-${crypto.randomUUID()}@test.local`,
    phone: '1', business_name: 'x', city: 'x',
  })

  it('a visitor (anon) may insert an application but not read, change or delete any', async () => {
    const anon = await asUser('anon')
    expect((await anon.from('collector_applications').insert(appRow())).error).toBeNull()
    const sel = await anon.from('collector_applications').select('id').limit(1)
    expect(sel.error?.code).toBe('42501')
    const del = await anon.from('collector_applications').delete().neq('id', crypto.randomUUID())
    expect(del.error?.code).toBe('42501')
  })

  it('a signed-in non-admin cannot change or delete applications', async () => {
    const buyerC = await asUser('open_buyer')
    const upd = await buyerC.from('collector_applications').update({ status: 'approved' }).neq('id', crypto.randomUUID())
    expect(upd.error?.code).toBe('42501')
    const del = await buyerC.from('collector_applications').delete().neq('id', crypto.randomUUID())
    expect(del.error?.code).toBe('42501')
  })
})
