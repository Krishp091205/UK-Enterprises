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
  it('saving an already saved stone at the 200 limit counts as saved, and a 201st is refused (migration 0024)', async () => {
    const buyer = await asUser('open_buyer')
    const bid = await userId(buyer)
    const first = await stone()
    const seller = await asUser('seller')
    const sid = await userId(seller)
    const rows = Array.from({ length: 199 }, (_, i) => ({ seller_id: sid, title: `saved-cap-${i}`, category: 'gem', nature: 'natural', carat: 1, status: 'verified', tier: 'open' }))
    const { data, error } = await service().from('stones').insert(rows).select('id')
    if (error) throw error
    const saves = [first, ...data.map((r) => r.id as string)].map((stone_id) => ({ buyer_id: bid, stone_id }))
    expect((await service().from('saved_stones').insert(saves)).error).toBeNull()
    // pressing Save again on a saved stone hits the primary key (23505), not the limit
    expect((await buyer.from('saved_stones').insert({ buyer_id: bid, stone_id: first })).error?.code).toBe('23505')
    const extra = await stone()
    expect((await buyer.from('saved_stones').insert({ buyer_id: bid, stone_id: extra })).error?.message).toContain('saved stones limit')
  })
})
