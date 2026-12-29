import { describe, it, expect, beforeAll } from 'vitest'
import { randomUUID } from 'node:crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import { asUser, service, userId } from './helpers'
import { findUserIdByEmail, submitApplicationCore } from '../../src/lib/accounts/collectors'

// Migration 0012.
let seller: SupabaseClient, buyer: SupabaseClient, sellerId: string
const pdf = new Blob(['%PDF-1.4 test'], { type: 'application/pdf' })

beforeAll(async () => {
  ;[seller, buyer] = await Promise.all([asUser('seller'), asUser('open_buyer')])
  sellerId = await userId(seller)
})

async function stone(status: string, certificate_path: string | null = null) {
  const { data, error } = await service().from('stones').insert({
    seller_id: sellerId, title: 't', status, category: 'diamond', nature: 'natural', carat: 1, clarity: 'VS1', certificate_path,
  }).select('id').single()
  if (error) throw error
  return data.id as string
}
const exists = async (id: string) => !!(await service().from('stones').select('id').eq('id', id).maybeSingle()).data

describe('seller listing removal', () => {
  it('removes own pending and rejected stones only', async () => {
    const [pending, rejected, verified] = await Promise.all([stone('pending_check'), stone('rejected'), stone('verified')])
    for (const id of [pending, rejected, verified]) await seller.from('stones').delete().eq('id', id)
    expect(await exists(pending)).toBe(false)
    expect(await exists(rejected)).toBe(false)
    expect(await exists(verified)).toBe(true)
  })

  it('another user cannot remove the seller’s stone', async () => {
    const id = await stone('pending_check')
    await buyer.from('stones').delete().eq('id', id)
    expect(await exists(id)).toBe(true)
  })
})

describe('seller file clean-up', () => {
  it('deletes an unused upload but keeps one a stone uses', async () => {
    const unused = `${sellerId}/${randomUUID()}.pdf`
    const used = `${sellerId}/${randomUUID()}.pdf`
    for (const p of [unused, used]) expect((await seller.storage.from('certificates').upload(p, pdf)).error).toBeNull()
    await stone('pending_check', used)
    await seller.storage.from('certificates').remove([unused, used])
    expect((await service().storage.from('certificates').exists(unused)).data).toBe(false)
    expect((await service().storage.from('certificates').exists(used)).data).toBe(true)
  })

  it('after an edit swaps the certificate, the old file can be deleted', async () => {
    const [oldCert, newCert] = [`${sellerId}/${randomUUID()}.pdf`, `${sellerId}/${randomUUID()}.pdf`]
    for (const p of [oldCert, newCert]) expect((await seller.storage.from('certificates').upload(p, pdf)).error).toBeNull()
    const id = await stone('rejected', oldCert)
    const upd = await seller.from('stones').update({ certificate_path: newCert }).eq('id', id).in('status', ['pending_check', 'rejected']).select('status')
    expect(upd.data?.[0]?.status).toBe('pending_check') // editing a rejected stone resubmits it
    await seller.storage.from('certificates').remove([oldCert, newCert])
    expect((await service().storage.from('certificates').exists(oldCert)).data).toBe(false)
    expect((await service().storage.from('certificates').exists(newCert)).data).toBe(true)
  })
})

describe('collector applications and lookups', () => {
  it('a repeat application for a pending email reports success and stores one row', async () => {
    const email = `dup-${randomUUID()}@test.local`
    const input = { full_name: 'A', email, phone: '1', business_name: 'B', city: 'C', note: null }
    const anon = await asUser('anon')
    expect(await submitApplicationCore(anon, input)).toEqual({ ok: true })
    expect(await submitApplicationCore(anon, { ...input, email: email.toUpperCase() })).toEqual({ ok: true })
    const { data } = await service().from('collector_applications').select('id').ilike('email', email)
    expect(data).toHaveLength(1)
  })

  it('finds a user by email for the service role only', async () => {
    const { data: { user } } = await buyer.auth.getUser()
    expect(await findUserIdByEmail(service(), user!.email!.toUpperCase())).toBe(user!.id)
    expect(await findUserIdByEmail(service(), `none-${randomUUID()}@test.local`)).toBeNull()
    expect((await buyer.rpc('find_user_id_by_email', { p_email: user!.email })).error).not.toBeNull()
  })
})
