import { describe, it, expect, beforeAll } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { asUser, service, userId } from './helpers'

// Migration 0011: the database rejects oversized text sent straight to the API.
let anon: SupabaseClient, buyer: SupabaseClient
let stoneId: string
const long = (n: number) => 'x'.repeat(n)

beforeAll(async () => {
  ;[anon, buyer] = await Promise.all([asUser('anon'), asUser('open_buyer')])
  const seller = await asUser('seller')
  const { data, error } = await service().from('stones')
    .insert({ seller_id: await userId(seller), title: 'limits test', status: 'verified', category: 'diamond', nature: 'natural', carat: 1, clarity: 'VS1' })
    .select('id').single()
  if (error) throw error
  stoneId = data.id
})

describe('input limits', () => {
  it('rejects an oversized collector application from an anonymous visitor', async () => {
    const { error } = await anon.from('collector_applications').insert({
      full_name: long(201), email: 'a@b.co', phone: '1', business_name: 'B', city: 'C',
    })
    expect(error).not.toBeNull()
  })

  it('rejects an oversized enquiry message sent straight to the API', async () => {
    const { error } = await buyer.from('enquiries').insert({
      stone_id: stoneId, buyer_id: await userId(buyer), message: long(1001),
    })
    expect(error).not.toBeNull()
  })

  it('rejects an oversized name on the caller’s own profile', async () => {
    const { error } = await buyer.from('profiles').update({ full_name: long(201) }).eq('id', await userId(buyer))
    expect(error).not.toBeNull()
  })

  it('trims an oversized sign-up name instead of failing the sign-up', async () => {
    const { data, error } = await service().auth.admin.createUser({
      email: `long-${Date.now()}@test.local`, password: 'Test-pass-123!', email_confirm: true,
      user_metadata: { role: 'buyer', full_name: long(500) },
    })
    expect(error).toBeNull()
    const { data: p } = await service().from('profiles').select('full_name').eq('id', data.user!.id).single()
    expect(p!.full_name).toHaveLength(200)
  })
})
