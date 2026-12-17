import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { esc, layout, signInBox } from '@/lib/email/layout'
import * as T from '@/lib/email/alertTemplates'
import { AUTH_TEMPLATES } from '@/lib/email/authTemplates'

const site = 'https://uk.example'
const stone = { title: 'Burmese Ruby <cushion>', carat: 2.1, priceInr: 450000 }
const withCode = { email: 'asha@x.co', name: 'Asha Rao', code: '482913' }

describe('email layout', () => {
  it('escapes text so a stone name or message cannot add HTML', () => {
    expect(esc(`<script>"&'`)).toBe('&lt;script&gt;&quot;&amp;&#39;')
    const html = signInBox({ username: '<b>@x.co', code: '123456' })
    expect(html).not.toContain('<b>@x.co')
  })
  it('is Gmail-safe: tables and inline styles, no <style> blocks or scripts', () => {
    const html = layout({ preheader: 'p', eyebrow: 'e', heading: 'h', body: '', footer: 'f', siteUrl: site })
    expect(html).toMatch(/^<!DOCTYPE html>/i)
    expect(html).toContain('<table')
    expect(html).not.toMatch(/<script|<link /i)
    expect(html).toContain('Never share your login code')
  })
})

describe('alert emails', () => {
  it('carry the username and the login code, in HTML and plain text', () => {
    const e = T.buyerReply({ siteUrl: site, reader: withCode, stone, reply: 'Yes, it is available.' })
    for (const body of [e.html, e.text]) {
      expect(body).toContain('asha@x.co')
      expect(body).toContain('482913')
      expect(body).toContain(`${site}/login/code?kind=email`)
    }
    expect(e.html).toContain('Hello Asha,')
    expect(e.html).toContain('Burmese Ruby &lt;cushion&gt;')
    expect(e.text).toContain('Yes, it is available.')
  })
  it('without a code, still give the username and do not mention a code above', () => {
    const e = T.buyerReleased({ siteUrl: site, reader: { email: 'asha@x.co' }, stone })
    expect(e.html).toContain('asha@x.co')
    expect(e.html).not.toContain('use the code above')
    expect(e.text).not.toContain('login code:')
  })
  it('tell the seller about an enquiry without the buyer\'s name, email or message', () => {
    const admin = T.adminNewEnquiry({ siteUrl: site, reader: withCode, kind: 'enquiry', stone, buyerName: 'Ravi Buyer', buyerEmail: 'ravi@b.co', message: 'Best price?' })
    expect(admin.html).toContain('ravi@b.co')
    expect(admin.html).toContain('Best price?')
    const seller = T.sellerNewEnquiry({ siteUrl: site, reader: withCode, kind: 'enquiry', stone })
    for (const body of [seller.html, seller.text, seller.subject]) {
      expect(body).not.toContain('Ravi')
      expect(body).not.toContain('ravi@b.co')
      expect(body).not.toContain('Best price?')
    }
  })
  it('send each reader to the right page', () => {
    expect(T.adminNewEnquiry({ siteUrl: site, reader: withCode, kind: 'reservation', stone, buyerName: 'R', buyerEmail: 'r@b.co', message: 'm' }).text).toContain(`${site}/admin/enquiries`)
    expect(T.sellerNewEnquiry({ siteUrl: site, reader: withCode, kind: 'enquiry', stone }).text).toContain(`${site}/seller`)
    expect(T.buyerReserved({ siteUrl: site, reader: withCode, stone, heldUntil: '18 Dec, 11:00 AM', hours: 24 }).text).toContain(`${site}/buyer`)
    expect(T.buyerReleased({ siteUrl: site, reader: withCode, stone }).text).toContain(`${site}/catalogue`)
    expect(T.adminNewApplication({ siteUrl: site, reader: withCode, applicant: { full_name: 'N', email: 'n@x.co', business_name: 'B', city: 'C' } }).text).toContain(`${site}/admin/collectors`)
  })
})

describe('Supabase auth templates', () => {
  it('each shows the username and the one-time code', () => {
    for (const [name, t] of Object.entries(AUTH_TEMPLATES)) {
      expect(t.html, name).toContain('{{ .Token }}')
      expect(t.html, name).toMatch(/\{\{ \.(New)?Email \}\}/)
      expect(t.subject, name).toContain('UK Enterprises')
    }
  })
  it('match the files in supabase/templates (run npm run email:templates after changing them)', () => {
    for (const [name, t] of Object.entries(AUTH_TEMPLATES)) {
      const file = readFileSync(join(process.cwd(), 'supabase', 'templates', `${name}.html`), 'utf8')
      expect(file.trimEnd(), name).toBe(t.html.trimEnd())
    }
  })
})
