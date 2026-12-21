import { describe, expect, it } from 'vitest'
import { asUser, service, userId } from './helpers'

// Saved stones (migration 0022). Needs a local Supabase with the migrations, like the other database tests.

async function stone(status = 'verified', tier = 'open') {
  const seller = await asUser('seller')
  const { data, error } = await service().from('stones').insert({
    seller_id: await userId(seller), title: 'saved-test', category: 'gem', nature: 'natural', carat: 1, status, tier,
  }).select('id').single()
  if (error) throw error
  return data.id as string
}

describe('saved stones', () => {
  it('a buyer saves, lists and unsaves their own stones only', async () => {
    const id = await stone()
    const a = await asUser('open_buyer'), b = await asUser('open_buyer')
    const aid = await userId(a)
    expect((await a.from('saved_stones').insert({ buyer_id: aid, stone_id: id })).error).toBeNull()
    expect((await a.from('saved_stones').select('stone_id')).data).toEqual([{ stone_id: id }])
    expect((await b.from('saved_stones').select('stone_id')).data).toEqual([])
    // b cannot delete a's save, nor save in a's name
    await b.from('saved_stones').delete().eq('buyer_id', aid)
    expect((await a.from('saved_stones').select('stone_id')).data).toHaveLength(1)
    expect((await b.from('saved_stones').insert({ buyer_id: aid, stone_id: id })).error).not.toBeNull()
    await a.from('saved_stones').delete().eq('stone_id', id)
    expect((await a.from('saved_stones').select('stone_id')).data).toEqual([])
  })
  it('visitors, sellers and admins cannot save; hidden, pending and collector-only stones cannot be saved by open buyers', async () => {
    const id = await stone()
    const anon = await asUser('anon')
    expect((await anon.from('saved_stones').select('stone_id')).error).not.toBeNull()
    const seller = await asUser('seller')
    expect((await seller.from('saved_stones').insert({ buyer_id: await userId(seller), stone_id: id })).error).not.toBeNull()
    const buyer = await asUser('open_buyer')
    const bid = await userId(buyer)
    for (const hidden of [await stone('pending_check'), await stone('rejected'), await stone('sold'), await stone('verified', 'collector')]) {
      expect((await buyer.from('saved_stones').insert({ buyer_id: bid, stone_id: hidden })).error).not.toBeNull()
    }
    const collector = await asUser('collector')
    expect((await collector.from('saved_stones').insert({ buyer_id: await userId(collector), stone_id: await stone('verified', 'collector') })).error).toBeNull()
  })
})
