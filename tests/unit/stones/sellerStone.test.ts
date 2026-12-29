import { describe, expect, it } from 'vitest'
import { MAX_PHOTOS, parseNewStone } from '@/lib/stones/sellerStone'

const uid = 'u1'
const base = { title: 'Blue sapphire', category: 'gem', nature: 'natural', carat: '1.25', clarity: 'VS1', price: '50000' }

function parse(over: Record<string, string> = {}, photos: string[] = []) {
  const f: Record<string, string> = { ...base, ...over }
  return parseNewStone((k) => f[k] ?? null, (k) => (k === 'photos' ? photos : []), uid)
}

describe('parseNewStone', () => {
  it('accepts a valid stone', () => {
    const r = parse({}, [`${uid}/a.jpg`])
    expect(r).toEqual({ value: expect.objectContaining({ title: 'Blue sapphire', carat: 1.25, price_inr: 50000, photos: [`${uid}/a.jpg`] }) })
  })

  it('accepts the number forms a browser sends', () => {
    for (const carat of ['2', '0.5', '.5', '1e1', '1.5E0']) expect(parse({ carat })).toHaveProperty('value')
    expect(parse({ price: '5e4' })).toEqual({ value: expect.objectContaining({ price_inr: 50000 }) })
  })

  it('refuses hex, binary, Infinity and other number forms for carat', () => {
    for (const carat of ['0x10', '0b1', '0o7', 'Infinity', '1,5', '1 5', '+1', '-1', '0', '1001', ''])
      expect(parse({ carat })).toHaveProperty('error')
  })

  it('refuses hex and fractions for price, and allows it blank', () => {
    for (const price of ['0x10', '1.5', '0', 'Infinity', '1e13']) expect(parse({ price })).toHaveProperty('error')
    expect(parse({ price: '' })).toEqual({ value: expect.objectContaining({ price_inr: null }) })
  })

  it('saves a repeated photo once', () => {
    const r = parse({}, [`${uid}/a.jpg`, `${uid}/a.jpg`, `${uid}/b.jpg`])
    expect(r).toEqual({ value: expect.objectContaining({ photos: [`${uid}/a.jpg`, `${uid}/b.jpg`] }) })
  })

  it('counts distinct photos against the limit', () => {
    const many = Array.from({ length: MAX_PHOTOS + 1 }, (_, i) => `${uid}/${i}.jpg`)
    expect(parse({}, many)).toHaveProperty('error')
    expect(parse({}, [...many.slice(0, MAX_PHOTOS), many[0]])).toHaveProperty('value')
  })

  it("refuses photos outside the seller's own folder", () => {
    for (const p of ['u2/a.jpg', `${uid}/../u2/a.jpg`, `${uid}/`]) expect(parse({}, [p])).toHaveProperty('error')
  })

  it('needs a clarity grade except for pearls, and a PDF certificate', () => {
    expect(parse({ clarity: '' })).toHaveProperty('error')
    expect(parse({ category: 'pearl', clarity: '' })).toEqual({ value: expect.objectContaining({ clarity: null }) })
    expect(parse({ certificate_path: `${uid}/c.png` })).toHaveProperty('error')
    // Added 19 Dec: with the lab and number filled in, so the error is the PDF rule and not the missing lab.
    expect(parse({ certificate_path: `${uid}/c.png`, cert_lab: 'GIA', cert_number: '2215437890' })).toEqual({ error: 'The certificate must be an uploaded PDF.' })
    expect(parse({ certificate_path: `${uid}/c.pdf`, cert_lab: 'GIA', cert_number: '2215437890' })).toHaveProperty('value')
  })

  it('needs the lab and report number with a certificate, and keeps them', () => {
    const cert = { certificate_path: `${uid}/c.pdf` }
    expect(parse(cert)).toEqual({ error: 'Choose the lab that issued the certificate.' })
    expect(parse({ ...cert, cert_lab: 'GIA' })).toHaveProperty('error')
    expect(parse({ ...cert, cert_lab: 'XYZ', cert_number: '1' })).toHaveProperty('error')
    expect(parse({ ...cert, cert_lab: 'IGI', cert_number: '  LG 6123/45-A  ' }))
      .toEqual({ value: expect.objectContaining({ cert_lab: 'IGI', cert_number: 'LG 6123/45-A' }) })
  })

  it('refuses a lab or report number without a certificate, and saves none', () => {
    expect(parse({ cert_lab: 'GIA' })).toHaveProperty('error')
    expect(parse({ cert_number: '123' })).toHaveProperty('error')
    expect(parse()).toEqual({ value: expect.objectContaining({ certificate_path: null, cert_lab: null, cert_number: null }) })
  })

  // Added 21 Dec after the break-and-recheck: raising the 300-character path cap went unnoticed.
  it('refuses photo and certificate paths over 300 characters', () => {
    const long = `${uid}/${'a'.repeat(300)}.jpg`
    expect(parse({}, [long])).toHaveProperty('error')
    expect(parse({}, [`${uid}/${'a'.repeat(290)}.jpg`])).toHaveProperty('value')
    expect(parse({ certificate_path: `${uid}/${'c'.repeat(300)}.pdf`, cert_lab: 'GIA', cert_number: 'G1' })).toHaveProperty('error')
  })
})
