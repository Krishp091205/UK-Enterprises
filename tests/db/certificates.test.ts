import { describe, expect, it } from 'vitest'
import { asUser, service, userId } from './helpers'

// Certificates feature, 19 Dec (migration 0021).

async function stone(over: Record<string, unknown> = {}) {
  const seller = await asUser('seller')
  const sid = await userId(seller)
  const { data, error } = await service().from('stones').insert({
    seller_id: sid, title: 'cert', category: 'diamond', nature: 'natural', carat: 1, clarity: 'VS1', status: 'verified',
    certificate_path: `${sid}/cert.pdf`, cert_lab: 'GIA', cert_number: '2215437890', ...over,
  }).select('id').single()
  if (error) throw error
  return { seller, sid, id: data.id as string }
}

describe('certificate lab and report number', () => {
  it('visitors and buyers see the lab through listed_stones, never the report number', async () => {
    const { id } = await stone()
    for (const c of [await asUser('anon'), await asUser('open_buyer')]) {
      const { data } = await c.from('listed_stones').select('has_certificate,cert_lab').eq('id', id).single()
      expect(data).toEqual({ has_certificate: true, cert_lab: 'GIA' })
      expect((await c.from('listed_stones').select('cert_number').eq('id', id)).error).not.toBeNull()
      expect((await c.from('listed_stones').select('certificate_path').eq('id', id)).error).not.toBeNull()
    }
  })

  it('the database refuses unknown labs, bad numbers, and details without a certificate', async () => {
    const seller = await asUser('seller')
    const sid = await userId(seller)
    const base = { seller_id: sid, title: 'c', category: 'diamond', nature: 'natural', carat: 1, clarity: 'VS1', certificate_path: `${sid}/c.pdf` }
    expect((await seller.from('stones').insert({ ...base, cert_lab: 'XYZ', cert_number: '1' })).error).not.toBeNull()
    expect((await seller.from('stones').insert({ ...base, cert_lab: 'GIA', cert_number: '<b>' })).error).not.toBeNull()
    expect((await seller.from('stones').insert({ ...base, cert_number: '123' })).error).not.toBeNull()
    expect((await seller.from('stones').insert({ ...base, certificate_path: null, cert_lab: 'GIA' })).error).not.toBeNull()
    expect((await seller.from('stones').insert({ ...base, cert_lab: 'IGI', cert_number: 'LG 6123/45-A' })).error).toBeNull()
  })

  it('sellers read their own report number, other sellers and buyers do not', async () => {
    const { seller, id } = await stone()
    expect((await seller.from('stones').select('cert_number').eq('id', id).single()).data!.cert_number).toBe('2215437890')
    expect((await (await asUser('seller')).from('stones').select('cert_number').eq('id', id)).data ?? []).toEqual([])
    expect((await (await asUser('open_buyer')).from('stones').select('cert_number').eq('id', id)).data ?? []).toEqual([])
    const admin = await asUser('admin')
    expect((await admin.from('stones').select('cert_number').eq('id', id).single()).data!.cert_number).toBe('2215437890')
  })

  it('stones with no certificate show no badge and no lab', async () => {
    const { id } = await stone({ certificate_path: null, cert_lab: null, cert_number: null })
    const { data } = await (await asUser('anon')).from('listed_stones').select('has_certificate,cert_lab').eq('id', id).single()
    expect(data).toEqual({ has_certificate: false, cert_lab: null })
  })
})
