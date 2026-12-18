import { describe, expect, it } from 'vitest'
import { asUser, service, userId } from './helpers'

const COLS = 'id,title,tier,carat,price_inr,status,seller_label'

describe('catalogue visibility and seller label', () => {
  it('shows collector stones only to collectors, with the computed seller label', async () => {
    const seller = await asUser('seller')
    const sid = await userId(seller)
    const svc = service()
    await svc.from('profiles').update({ seller_kind: 'private' }).eq('id', sid)
    const mk = (tier: string, title: string) => ({
      seller_id: sid, title, tier, category: 'gem', nature: 'natural', carat: 1, clarity: 'VS1', status: 'verified', price_inr: null,
    })
    const { data: rows, error } = await svc.from('stones').insert([mk('open', 'cat-open'), mk('collector', 'cat-coll')]).select('id,tier')
    expect(error).toBeNull()
    const coll = rows!.find((r) => r.tier === 'collector')!.id
    const open = rows!.find((r) => r.tier === 'open')!.id

    for (const role of ['anon', 'open_buyer'] as const) {
      const c = await asUser(role)
      const { data } = await c.from('listed_stones').select(COLS).eq('id', coll).maybeSingle()
      expect(data).toBeNull()
    }
    const collector = await asUser('collector')
    const { data: seen } = await collector.from('listed_stones').select(COLS).eq('id', coll).maybeSingle()
    expect(seen?.seller_label).toBe('UK Enterprises Collection')
    const { data: o } = await (await asUser('anon')).from('listed_stones').select(COLS).eq('id', open).maybeSingle()
    expect(o?.price_inr).toBeNull()
  })
})

describe('stone storage paths', () => {
  it('rejects paths outside the seller folder', async () => {
    const a = await asUser('seller')
    const b = await asUser('seller')
    const aid = await userId(a)
    const bid = await userId(b)
    const base = { seller_id: aid, title: 'path-test', category: 'gem', nature: 'natural', carat: 1, clarity: 'VS1' }
    const bad = await a.from('stones').insert({ ...base, certificate_path: `${bid}/cert.pdf` })
    expect(bad.error).not.toBeNull()
    const badPhoto = await a.from('stones').insert({ ...base, photos: [`${bid}/p.jpg`] })
    expect(badPhoto.error).not.toBeNull()
    const ok = await a.from('stones').insert({ ...base, certificate_path: `${aid}/cert.pdf`, photos: [`${aid}/p.jpg`] }).select('id').single()
    expect(ok.error).toBeNull()
    const upd = await a.from('stones').update({ certificate_path: `${bid}/cert.pdf` }).eq('id', ok.data!.id)
    expect(upd.error).not.toBeNull()
  })

  it('rejects paths containing ..', async () => {
    const a = await asUser('seller')
    const aid = await userId(a)
    const base = { seller_id: aid, title: 'dotdot', category: 'gem', nature: 'natural', carat: 1, clarity: 'VS1' }
    expect((await a.from('stones').insert({ ...base, photos: [`${aid}/../x/p.jpg`] })).error).not.toBeNull()
    expect((await a.from('stones').insert({ ...base, certificate_path: `${aid}/../x/c.pdf` })).error).not.toBeNull()
  })
})

describe('bucket limits', () => {
  it('refuses wrong type and oversize uploads', async () => {
    const a = await asUser('seller')
    const id = await userId(a)
    const txt = await a.storage.from('stone-photos').upload(`${id}/x.txt`, new Blob(['hi'], { type: 'text/plain' }), { contentType: 'text/plain' })
    expect(txt.error).not.toBeNull()
    const big = await a.storage.from('stone-photos').upload(`${id}/big.png`, new Blob([new Uint8Array(5 * 1024 * 1024 + 1)], { type: 'image/png' }), { contentType: 'image/png' })
    expect(big.error).not.toBeNull()
    const cert = await a.storage.from('certificates').upload(`${id}/c.png`, new Blob(['x'], { type: 'image/png' }), { contentType: 'image/png' })
    expect(cert.error).not.toBeNull()
    const ok = await a.storage.from('certificates').upload(`${id}/c.pdf`, new Blob(['%PDF-1.4'], { type: 'application/pdf' }), { contentType: 'application/pdf' })
    expect(ok.error).toBeNull()
  })
})
