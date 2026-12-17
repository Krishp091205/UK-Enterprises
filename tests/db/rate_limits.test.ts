import { describe, it, expect, beforeAll } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { asUser, service, userId } from './helpers'

// Migration 0017: at most 20 enquiries a buyer per hour; sign-in tries are counted only by the server.
let buyer: SupabaseClient, me: string, stones: string[]

beforeAll(async () => {
  buyer = await asUser('open_buyer')
  me = await userId(buyer)
  const sellerId = await userId(await asUser('seller'))
  const { data, error } = await service().from('stones')
    .insert(Array.from({ length: 22 }, (_, i) => ({ seller_id: sellerId, title: `rate test ${i}`, status: 'verified', category: 'diamond', nature: 'natural', carat: 1, clarity: 'VS1' })))
    .select('id')
  if (error) throw error
  stones = data.map((s) => s.id)
})

describe('enquiry rate limit', () => {
  it('takes 20 enquiries in an hour, even sent at once, and refuses the rest', async () => {
    const rs = await Promise.all(stones.map((id) => buyer.from('enquiries').insert({ stone_id: id, buyer_id: me, message: 'hi' })))
    expect(rs.filter((r) => !r.error)).toHaveLength(20)
    expect(rs.filter((r) => r.error?.message.includes('enquiry rate limit reached'))).toHaveLength(2)
  })

  it('still lets a buyer at the limit reserve a stone', async () => {
    const { data } = await service().from('stones')
      .insert({ seller_id: (await service().from('stones').select('seller_id').eq('id', stones[0]).single()).data!.seller_id, title: 'rate test reserve', status: 'verified', category: 'diamond', nature: 'natural', carat: 1, clarity: 'VS1' })
      .select('id').single()
    const { error } = await buyer.rpc('reserve_stone', { stone: data!.id })
    expect(error).toBeNull()
  })
})

describe('sign-in limit', () => {
  it('only the server can count sign-in tries', async () => {
    const { error } = await buyer.rpc('login_allowed', { p_key: 'x', p_max: 1 })
    expect(error).not.toBeNull()
    const { error: read } = await buyer.from('login_attempts').select('key')
    expect(read).not.toBeNull()
  })

  it('allows up to the limit in 15 minutes, then refuses', async () => {
    const key = `test-${crypto.randomUUID()}`
    const got = []
    for (let i = 0; i < 4; i++) got.push((await service().rpc('login_allowed', { p_key: key, p_max: 3 })).data)
    expect(got).toEqual([true, true, true, false])
  })
})

describe('sign-in limit fixes (migration 0019)', () => {
  it('a refused try is not recorded, so retrying while locked out does not push the lockout back', async () => {
    const key = `test-${crypto.randomUUID()}`
    for (let i = 0; i < 5; i++) await service().rpc('login_allowed', { p_key: key, p_max: 3 })
    const { count } = await service().from('login_attempts').select('key', { count: 'exact', head: true }).eq('key', key)
    expect(count).toBe(3)
  })

  it('a successful sign-in clears the account count and takes one try off the connection count', async () => {
    const acct = `test-${crypto.randomUUID()}`
    const conn = `test-${crypto.randomUUID()}`
    for (let i = 0; i < 3; i++) {
      await service().rpc('login_allowed', { p_key: acct, p_max: 3 })
      await service().rpc('login_allowed', { p_key: conn, p_max: 3 })
    }
    expect((await service().rpc('login_allowed', { p_key: conn, p_max: 3 })).data).toBe(false)
    expect((await service().rpc('login_succeeded', { p_key: acct, p_clear: true })).error).toBeNull()
    expect((await service().rpc('login_succeeded', { p_key: conn, p_clear: false })).error).toBeNull()
    expect((await service().rpc('login_allowed', { p_key: acct, p_max: 3 })).data).toBe(true)
    expect((await service().rpc('login_allowed', { p_key: conn, p_max: 3 })).data).toBe(true)
    expect((await service().rpc('login_allowed', { p_key: conn, p_max: 3 })).data).toBe(false)
  })

  it('only the server can take a try off', async () => {
    const { error } = await buyer.rpc('login_succeeded', { p_key: 'x', p_clear: true })
    expect(error).not.toBeNull()
  })
})

describe('listing and application limits', () => {
  it('a seller can add 40 listings in an hour, then is refused', async () => {
    const seller = await asUser('seller')
    const id = await userId(seller)
    const row = { seller_id: id, title: 'limit test', category: 'diamond', nature: 'natural', carat: 1 }
    const rs = await Promise.all(Array.from({ length: 42 }, () => seller.from('stones').insert(row)))
    expect(rs.filter((r) => !r.error)).toHaveLength(40)
    expect(rs.filter((r) => r.error?.message.includes('listing rate limit reached'))).toHaveLength(2)
  })

  it('the server is not held to the visitor application cap', async () => {
    const { error } = await service().from('collector_applications')
      .insert({ full_name: 'x', email: `cap-${crypto.randomUUID()}@test.local`, phone: '1', business_name: 'x', city: 'x' })
    expect(error).toBeNull()
  })
})
