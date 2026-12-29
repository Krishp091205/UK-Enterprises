import { describe, it, expect, beforeAll } from 'vitest'
import { execFileSync } from 'node:child_process'
import type { SupabaseClient } from '@supabase/supabase-js'
import { asUser, pendingSeller, service, userId } from './helpers'

let anon: SupabaseClient, buyer: SupabaseClient, collector: SupabaseClient
let seller: SupabaseClient, admin: SupabaseClient
let sellerId: string
const ids: Record<string, string> = {}

async function mkStone(tier: 'open' | 'collector', status: string, title: string) {
  const { data, error } = await service()
    .from('stones')
    .insert({ seller_id: sellerId, title, tier, status, category: 'diamond', nature: 'natural', carat: 1.2, clarity: 'VS1' })
    .select('id').single()
  if (error) throw error
  return data.id as string
}

beforeAll(async () => {
  ;[anon, buyer, collector, seller, admin] = await Promise.all([
    asUser('anon'), asUser('open_buyer'), asUser('collector'), asUser('seller'), asUser('admin'),
  ])
  sellerId = await userId(seller)
  ids.open = await mkStone('open', 'verified', 'open verified')
  ids.collector = await mkStone('collector', 'verified', 'collector verified')
  ids.pending = await mkStone('open', 'pending_check', 'open pending')
})

const visible = async (c: SupabaseClient) =>
  ((await c.from('listed_stones').select('id')).data ?? []).map((r) => r.id)

describe('stone visibility', () => {
  it('anon and open buyer see only the verified open stone', async () => {
    for (const c of [anon, buyer]) {
      const v = await visible(c)
      expect(v).toContain(ids.open)
      expect(v).not.toContain(ids.collector)
      expect(v).not.toContain(ids.pending)
    }
  })
  it('collector sees both verified tiers, not pending', async () => {
    const v = await visible(collector)
    expect(v).toContain(ids.open)
    expect(v).toContain(ids.collector)
    expect(v).not.toContain(ids.pending)
  })
  it('open buyer cannot fetch a collector stone by id', async () => {
    const { data } = await buyer.from('listed_stones').select('id').eq('id', ids.collector)
    expect(data).toEqual([])
  })
})

describe('seller trigger', () => {
  it('forces pending_check on insert', async () => {
    const { data, error } = await seller.from('stones')
      .insert({ seller_id: sellerId, title: 's', category: 'gem', nature: 'natural', carat: 2, status: 'verified', tier: 'collector' })
      .select('status, tier').single()
    expect(error).toBeNull()
    expect(data!.status).toBe('pending_check')
    expect(data!.tier).toBe('open')
  })
  it('refuses seller update of status or tier', async () => {
    const id = await mkStone('open', 'pending_check', 'mine')
    expect((await seller.from('stones').update({ status: 'verified' }).eq('id', id)).error).not.toBeNull()
    expect((await seller.from('stones').update({ tier: 'collector' }).eq('id', id)).error).not.toBeNull()
    const { data } = await service().from('stones').select('status, tier').eq('id', id).single()
    expect(data).toEqual({ status: 'pending_check', tier: 'open' })
  })
  it('admin can verify', async () => {
    const id = await mkStone('open', 'pending_check', 'to verify')
    const { error } = await admin.from('stones').update({ status: 'verified', tier: 'collector' }).eq('id', id)
    expect(error).toBeNull()
  })
})

describe('reserve_stone', () => {
  it('reserves a verified stone once', async () => {
    const id = await mkStone('open', 'verified', 'to reserve')
    const first = await buyer.rpc('reserve_stone', { stone: id })
    expect(first.error).toBeNull()
    expect(first.data).toBeTruthy()
    const { data } = await service().from('stones').select('status').eq('id', id).single()
    expect(data!.status).toBe('reserved')
    const second = await collector.rpc('reserve_stone', { stone: id })
    expect(second.error?.message).toContain('stone not available')
    const { count } = await service().from('enquiries').select('*', { count: 'exact', head: true }).eq('stone_id', id)
    expect(count).toBe(1)
  })
  it('refuses open buyer reserving a collector stone', async () => {
    const id = await mkStone('collector', 'verified', 'collector only')
    expect((await buyer.rpc('reserve_stone', { stone: id })).error?.message).toContain('stone not available')
  })
})

describe('collector_applications', () => {
  it('anon can insert, cannot select', async () => {
    const ins = await anon.from('collector_applications').insert({
      full_name: 'A', email: `a-${Date.now()}@x.test`, phone: '1', business_name: 'B', city: 'Jaipur',
    })
    expect(ins.error).toBeNull()
    const sel = await anon.from('collector_applications').select('id')
    expect(sel.data ?? []).toEqual([])
  })
  it('anon cannot insert as approved', async () => {
    const ins = await anon.from('collector_applications').insert({
      full_name: 'A', email: 'b@x.test', phone: '1', business_name: 'B', city: 'Jaipur', status: 'approved',
    })
    expect(ins.error).not.toBeNull()
  })
  it('admin can read', async () => {
    const { data } = await admin.from('collector_applications').select('id')
    expect((data ?? []).length).toBeGreaterThan(0)
  })
})

describe('profiles', () => {
  it('user cannot change own role/status/tier', async () => {
    const id = await userId(buyer)
    for (const patch of [{ role: 'admin' }, { buyer_tier: 'collector' }, { status: 'rejected' }]) {
      await buyer.from('profiles').update(patch).eq('id', id)
    }
    const { data } = await service().from('profiles').select('role,buyer_tier,status').eq('id', id).single()
    expect(data).toEqual({ role: 'buyer', buyer_tier: 'open', status: 'approved' })
  })
  it('a seller cannot make themselves a private seller, and no one can edit another profile', async () => {
    const { error } = await seller.from('profiles').update({ seller_kind: 'private' }).eq('id', sellerId)
    expect(error).not.toBeNull()
    const buyerId = await userId(buyer)
    await seller.from('profiles').update({ full_name: 'Changed by seller' }).eq('id', buyerId)
    const { data } = await service().from('profiles').select('seller_kind').eq('id', sellerId).single()
    expect(data).toEqual({ seller_kind: 'open' })
    const { data: b } = await service().from('profiles').select('full_name').eq('id', buyerId).single()
    expect(b?.full_name).not.toBe('Changed by seller')
  })
  it('names are limited to 200 characters', async () => {
    const id = await userId(buyer)
    expect((await buyer.from('profiles').update({ full_name: 'x'.repeat(201) }).eq('id', id)).error).not.toBeNull()
    expect((await buyer.from('profiles').update({ full_name: 'Asha' }).eq('id', id)).error).toBeNull()
  })
  it('signup trigger ignores admin/collector self-signup', async () => {
    const { data, error } = await service().auth.admin.createUser({
      email: `evil-${Date.now()}@test.local`, password: 'Test-pass-123!', email_confirm: true,
      user_metadata: { role: 'admin', buyer_tier: 'collector', status: 'approved' },
    })
    expect(error).toBeNull()
    const { data: p } = await service().from('profiles').select('role,buyer_tier,status').eq('id', data.user!.id).single()
    expect(p).toEqual({ role: 'buyer', buyer_tier: 'open', status: 'approved' })
  })
  it('new seller signup is pending/open', async () => {
    const { data: u } = await service().auth.admin.createUser({
      email: `s-${Date.now()}@test.local`, password: 'Test-pass-123!', email_confirm: true,
      user_metadata: { role: 'seller', business_name: 'Gems Co' },
    })
    const { data } = await service().from('profiles').select('role,status,seller_kind,business_name').eq('id', u.user!.id).single()
    expect(data).toEqual({ role: 'seller', status: 'pending', seller_kind: 'open', business_name: 'Gems Co' })
  })
  it('user reads only own profile', async () => {
    const { data } = await buyer.from('profiles').select('id')
    expect(data).toHaveLength(1)
  })
})

describe('seller_orders view', () => {
  it('shows the seller their orders without buyer_id', async () => {
    const id = await mkStone('open', 'sold', 'sold one')
    const buyerId = await userId(buyer)
    await service().from('orders').insert({ stone_id: id, buyer_id: buyerId, amount_inr: 100000, commission_inr: 5000 })
    const { data, error } = await seller.from('seller_orders').select('*').eq('stone_id', id)
    expect(error).toBeNull()
    expect(data).toHaveLength(1)
    expect(Object.keys(data![0])).not.toContain('buyer_id')
    expect((await buyer.from('seller_orders').select('*')).data ?? []).toEqual([])
    expect((await anon.from('seller_orders').select('*')).error).not.toBeNull()
  })
})

describe('storage', () => {
  it('certificate download by open buyer without signed URL is denied', async () => {
    const path = `${sellerId}/cert-${Date.now()}.pdf`
    const up = await service().storage.from('certificates').upload(path, new Blob(['%PDF-1.4 test'], { type: 'application/pdf' }), { contentType: 'application/pdf' })
    expect(up.error).toBeNull()
    const dl = await buyer.storage.from('certificates').download(path)
    expect(dl.error).not.toBeNull()
    expect(dl.data).toBeNull()
    const signed = await service().storage.from('certificates').createSignedUrl(path, 60)
    expect(signed.data?.signedUrl).toBeTruthy()
  })
  it('stone-photos is private: buyers cannot list or download, owner can', async () => {
    const path = `${sellerId}/p-${Date.now()}.png`
    await service().storage.from('stone-photos').upload(path, new Blob(['x'], { type: 'image/png' }), { contentType: 'image/png' })
    expect((await buyer.storage.from('stone-photos').download(path)).error).not.toBeNull()
    const l = await buyer.storage.from('stone-photos').list(sellerId)
    expect(l.data ?? []).toEqual([])
    expect((await anon.storage.from('stone-photos').download(path)).error).not.toBeNull()
    expect((await seller.storage.from('stone-photos').download(path)).error).toBeNull()
    expect((await admin.storage.from('stone-photos').download(path)).error).toBeNull()
    const ps = await pendingSeller()
    expect((await ps.storage.from('stone-photos').download(path)).error).not.toBeNull()
    expect((await ps.storage.from('stone-photos').list(sellerId)).data ?? []).toEqual([])
  })
})

describe('schema', () => {
  it('stones has no origin/source/location column', () => {
    const out = execFileSync('docker', ['exec', 'supabase_db_UK-Enterprises', 'psql', '-U', 'postgres', '-tAc',
      "select column_name from information_schema.columns where table_schema='public' and table_name='stones' and (column_name ilike '%origin%' or column_name ilike '%source%' or column_name ilike '%location%')"
    ]).toString().trim()
    expect(out).toBe('')
  })
  it('stones table exists with columns', () => {
    const out = execFileSync('docker', ['exec', 'supabase_db_UK-Enterprises', 'psql', '-U', 'postgres', '-tAc',
      "select count(*) from information_schema.columns where table_schema='public' and table_name='stones'"
    ]).toString().trim()
    expect(Number(out)).toBeGreaterThan(10)
  })
})

describe('review fixes', () => {
  it('buyer cannot insert enquiry with reply or non-open status', async () => {
    const buyerId = await userId(buyer)
    const base = { stone_id: ids.open, buyer_id: buyerId, message: 'hi' }
    expect((await buyer.from('enquiries').insert({ ...base, status: 'replied' })).error).not.toBeNull()
    expect((await buyer.from('enquiries').insert({ ...base, admin_reply: 'x' })).error).not.toBeNull()
    expect((await buyer.from('enquiries').insert(base)).error).toBeNull()
  })

  it('reservation limit is 3 per buyer', async () => {
    const b = await asUser('open_buyer')
    for (let i = 0; i < 3; i++) {
      const id = await mkStone('open', 'verified', `lim ${i}`)
      expect((await b.rpc('reserve_stone', { stone: id })).error).toBeNull()
    }
    const id4 = await mkStone('open', 'verified', 'lim 4')
    const r = await b.rpc('reserve_stone', { stone: id4 })
    expect(r.error?.message).toContain('reservation limit reached')
    const { data } = await service().from('stones').select('status').eq('id', id4).single()
    expect(data!.status).toBe('verified')
  })

  it('security definer functions pin search_path with pg_temp', () => {
    const out = execFileSync('docker', ['exec', 'supabase_db_UK-Enterprises', 'psql', '-U', 'postgres', '-tAc',
      "select p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.prosecdef and not coalesce(p.proconfig::text,'') like '%search_path=public, pg_temp%'"
    ]).toString().trim()
    expect(out).toBe('')
  })

  it('seller_label gives the right label for private and open sellers', async () => {
    const { data: u } = await service().auth.admin.createUser({
      email: `priv-${Date.now()}@test.local`, password: 'Test-pass-123!', email_confirm: true,
      user_metadata: { role: 'seller' },
    })
    await service().from('profiles').update({ seller_kind: 'private', status: 'approved' }).eq('id', u.user!.id)
    const { data: ps, error: pe } = await service().from('stones')
      .insert({ seller_id: u.user!.id, title: 'private', tier: 'open', status: 'verified', category: 'gem', nature: 'natural', carat: 1 })
      .select('id').single()
    expect(pe).toBeNull()
    const priv = await buyer.from('listed_stones').select('id, seller_label').eq('id', ps!.id).single()
    expect(priv.error).toBeNull()
    expect(priv.data!.seller_label).toBe('UK Enterprises Collection')
    const open = await buyer.from('listed_stones').select('id, seller_label').eq('id', ids.open).single()
    expect(open.data!.seller_label).toBe('Verified seller')
  })

  it('rejected stone returns to pending_check when the owner edits it', async () => {
    const id = await mkStone('open', 'rejected', 'resubmit')
    const { error } = await seller.from('stones').update({ title: 'resubmit v2' }).eq('id', id)
    expect(error).toBeNull()
    const { data } = await service().from('stones').select('status,title').eq('id', id).single()
    expect(data).toEqual({ status: 'pending_check', title: 'resubmit v2' })
  })

  it('pending seller cannot insert a stone', async () => {
    const ps = await pendingSeller()
    const { error } = await ps.from('stones').insert({
      seller_id: await userId(ps), title: 'x', category: 'gem', nature: 'natural', carat: 1,
    })
    expect(error).not.toBeNull()
  })

  it('seller cannot update a verified stone', async () => {
    await seller.from('stones').update({ title: 'hacked' }).eq('id', ids.open)
    const { data } = await service().from('stones').select('title').eq('id', ids.open).single()
    expect(data!.title).toBe('open verified')
  })

  it('service role can still update guarded columns', async () => {
    const id = await mkStone('open', 'pending_check', 'svc')
    const { error } = await service().from('stones').update({ status: 'verified', tier: 'collector' }).eq('id', id)
    expect(error).toBeNull()
  })
})
