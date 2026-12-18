import { describe, expect, it } from 'vitest'
import { asUser, service, userId } from './helpers'

// Security review 18 Dec, items 1 and 2 (migration 0020).

async function listedStone() {
  const seller = await asUser('seller')
  const sid = await userId(seller)
  const { data, error } = await service().from('stones').insert({
    seller_id: sid, title: 'private-cols', category: 'gem', nature: 'natural', carat: 1, status: 'verified',
    check_note: 'factory note', certificate_path: `${sid}/cert.pdf`,
    photos: [`${sid}/a.jpg`, `someone-else/b.jpg`],
  }).select('id').single()
  if (error) throw error
  return { seller, sid, id: data.id as string }
}

describe('stone columns visitors and buyers can read', () => {
  it('visitors and buyers cannot read the stones table, only listed_stones', async () => {
    const { id } = await listedStone()
    const anon = await asUser('anon')
    expect((await anon.from('stones').select('id').eq('id', id)).error).not.toBeNull()
    const buyer = await asUser('open_buyer')
    expect((await buyer.from('stones').select('id,seller_id,check_note,certificate_path').eq('id', id)).data ?? []).toEqual([])
    for (const c of [anon, buyer]) {
      const { data } = await c.from('listed_stones').select('id,photos,has_certificate').eq('id', id).single()
      expect(data!.has_certificate).toBe(true)
      expect(data!.photos).toHaveLength(1) // the path outside the seller's folder is left out
    }
  })

  it('listed_stones has no seller_id, check_note or certificate_path column', async () => {
    const { id } = await listedStone()
    const anon = await asUser('anon')
    for (const col of ['seller_id', 'check_note', 'certificate_path']) {
      expect((await anon.from('listed_stones').select(col).eq('id', id)).error).not.toBeNull()
    }
  })

  it('sellers still read every column of their own stones, and admins of all stones', async () => {
    const { seller, id } = await listedStone()
    const { data: own } = await seller.from('stones').select('check_note,certificate_path').eq('id', id).single()
    expect(own!.check_note).toBe('factory note')
    const other = await asUser('seller')
    expect((await other.from('stones').select('check_note').eq('id', id)).data ?? []).toEqual([])
    const admin = await asUser('admin')
    expect((await admin.from('stones').select('check_note').eq('id', id).single()).data!.check_note).toBe('factory note')
  })

  it('a buyer can still enquire on a listed stone', async () => {
    const { id } = await listedStone()
    const buyer = await asUser('open_buyer')
    const { error } = await buyer.from('enquiries').insert({ stone_id: id, buyer_id: await userId(buyer), message: 'hi' })
    expect(error).toBeNull()
  })
})

describe('order columns buyers can read', () => {
  it('buyers read their orders through buyer_orders, without commission', async () => {
    const { id: stoneId } = await listedStone()
    const buyer = await asUser('open_buyer')
    const { data: o } = await service().from('orders').insert({
      stone_id: stoneId, buyer_id: await userId(buyer), amount_inr: 100000, commission_inr: 5000,
    }).select('id').single()
    expect((await buyer.from('orders').select('commission_inr').eq('id', o!.id)).data ?? []).toEqual([])
    expect((await buyer.from('buyer_orders').select('commission_inr').eq('id', o!.id)).error).not.toBeNull()
    const { data } = await buyer.from('buyer_orders').select('id,amount_inr,status,payment_ref').eq('id', o!.id).single()
    expect(data).toEqual({ id: o!.id, amount_inr: 100000, status: 'awaiting_payment', payment_ref: null })
    const other = await asUser('open_buyer')
    expect((await other.from('buyer_orders').select('id').eq('id', o!.id)).data ?? []).toEqual([])
    expect((await (await asUser('anon')).from('buyer_orders').select('id')).error).not.toBeNull()
  })
})
