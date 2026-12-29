import { describe, expect, it } from 'vitest'
import { CERT_LABS, CERT_LAB_NAMES, CERT_NUMBER, certBadge, certLabName, parseCertDetails } from '@/lib/stones/certificates'
import { readFileSync } from 'node:fs'

describe('certificate badge', () => {
  it('shows only for stones with a certificate on file', () => {
    expect(certBadge({ has_certificate: false, cert_lab: 'GIA' })).toBeNull()
    expect(certBadge({ has_certificate: null, cert_lab: null })).toBeNull()
    expect(certBadge({})).toBeNull()
  })
  it('names the lab, or just says Certified for no lab, an unknown one or "other"', () => {
    expect(certBadge({ has_certificate: true, cert_lab: 'GIA' })).toBe('Certified · GIA')
    expect(certBadge({ has_certificate: true, cert_lab: 'GUBELIN' })).toBe('Certified · Gübelin')
    for (const cert_lab of [null, 'OTHER', 'gia', 'toString', '__proto__']) expect(certBadge({ has_certificate: true, cert_lab })).toBe('Certified')
  })
  it('lab names are looked up safely', () => {
    expect(certLabName('IGI')).toBe('IGI')
    for (const v of [null, undefined, '', 'constructor', 'XYZ']) expect(certLabName(v)).toBeNull()
  })
})

describe('certificate lab and report number', () => {
  it('needs both with a certificate, and trims the number', () => {
    expect(parseCertDetails('', '', true)).toHaveProperty('error')
    expect(parseCertDetails('GIA', '', true)).toHaveProperty('error')
    expect(parseCertDetails('GIA', ' 2215  437890 ', true)).toEqual({ value: { cert_lab: 'GIA', cert_number: '2215 437890' } })
  })
  it('refuses report numbers labs do not print', () => {
    for (const n of ['-123', '<b>1</b>', '1;drop', 'a'.repeat(41), '12\u0000', 'ü1']) expect(parseCertDetails('GIA', n, true)).toHaveProperty('error')
    for (const n of ['1', 'LG601234567', 'GRS2026-123456', '12/34.5', 'a'.repeat(40)]) expect(parseCertDetails('IGI', n, true)).toHaveProperty('value')
  })
  it('allows neither without a certificate', () => {
    expect(parseCertDetails('', '', false)).toEqual({ value: { cert_lab: null, cert_number: null } })
    expect(parseCertDetails('GIA', '', false)).toHaveProperty('error')
    expect(parseCertDetails('', '1', false)).toHaveProperty('error')
  })
  it('every lab has a name', () => {
    for (const l of CERT_LABS) expect(CERT_LAB_NAMES[l]).toBeTruthy()
  })
  it('matches the database check in migration 0021 (same labs, same number rule)', () => {
    const sql = readFileSync('supabase/migrations/0021_certificate_details.sql', 'utf8')
    const labs = sql.match(/cert_lab in \(([^)]*)\)/)![1].split(',').map((s) => s.trim().replace(/'/g, ''))
    expect(labs).toEqual([...CERT_LABS])
    expect(sql).toContain(`cert_number ~ '${CERT_NUMBER.source}'`)
  })
})

describe('seller form', () => {
  it('checks the lab and report number before any upload', () => {
    const src = readFileSync('src/app/seller/new/NewStoneForm.tsx', 'utf8')
    const check = src.indexOf('parseCertDetails(')
    expect(check).toBeGreaterThan(0)
    expect(check).toBeLessThan(src.indexOf('.upload('))
    expect(check).toBeLessThan(src.indexOf('auth.getUser()'))
  })
})
