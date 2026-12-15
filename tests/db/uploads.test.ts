import { describe, it, expect, beforeAll } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { asUser, pendingSeller, userId } from './helpers'

let seller: SupabaseClient, other: SupabaseClient, buyer: SupabaseClient
let sid: string, oid: string
const png = (bytes = 10) => new Blob([new Uint8Array(bytes)], { type: 'image/png' })
const pdf = () => new Blob(['%PDF-1.4 test'], { type: 'application/pdf' })
const name = (folder: string, ext: string) => `${folder}/${crypto.randomUUID()}.${ext}`

beforeAll(async () => {
  ;[seller, other, buyer] = await Promise.all([asUser('seller'), asUser('seller'), asUser('open_buyer')])
  ;[sid, oid] = await Promise.all([userId(seller), userId(other)])
})

describe('seller uploads', () => {
  it('an approved seller can upload a photo and a PDF to their own folder', async () => {
    expect((await seller.storage.from('stone-photos').upload(name(sid, 'png'), png(), { contentType: 'image/png' })).error).toBeNull()
    expect((await seller.storage.from('certificates').upload(name(sid, 'pdf'), pdf(), { contentType: 'application/pdf' })).error).toBeNull()
  })

  it("no one can upload into another seller's folder", async () => {
    expect((await seller.storage.from('stone-photos').upload(name(oid, 'png'), png(), { contentType: 'image/png' })).error).not.toBeNull()
    expect((await seller.storage.from('certificates').upload(name(oid, 'pdf'), pdf(), { contentType: 'application/pdf' })).error).not.toBeNull()
  })

  it('buyers and pending sellers cannot upload', async () => {
    const bid = await userId(buyer)
    expect((await buyer.storage.from('stone-photos').upload(name(bid, 'png'), png(), { contentType: 'image/png' })).error).not.toBeNull()
    const ps = await pendingSeller()
    const pid = await userId(ps)
    expect((await ps.storage.from('stone-photos').upload(name(pid, 'png'), png(), { contentType: 'image/png' })).error).not.toBeNull()
  })

  it('photos must be pictures under 5 MB, certificates must be PDFs', async () => {
    const html = new Blob(['<script>alert(1)</script>'], { type: 'text/html' })
    expect((await seller.storage.from('stone-photos').upload(name(sid, 'html'), html, { contentType: 'text/html' })).error).not.toBeNull()
    expect((await seller.storage.from('stone-photos').upload(name(sid, 'png'), png(5 * 1024 * 1024 + 1), { contentType: 'image/png' })).error).not.toBeNull()
    expect((await seller.storage.from('certificates').upload(name(sid, 'pdf'), png(), { contentType: 'image/png' })).error).not.toBeNull()
  })

  it('a seller can delete an unused upload but not a photo a listing uses', async () => {
    const used = name(sid, 'png'), spare = name(sid, 'png')
    for (const p of [used, spare]) await seller.storage.from('stone-photos').upload(p, png(), { contentType: 'image/png' })
    const { error } = await seller.from('stones').insert({
      seller_id: sid, title: 'Upload test', category: 'gem', nature: 'natural', carat: 1, clarity: 'VS1', photos: [used],
    })
    expect(error).toBeNull()
    expect((await seller.storage.from('stone-photos').remove([used])).data ?? []).toEqual([])
    expect((await seller.storage.from('stone-photos').remove([spare])).data).toHaveLength(1)
    expect((await other.storage.from('stone-photos').remove([used])).data ?? []).toEqual([])
  })
})
