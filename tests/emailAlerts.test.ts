import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('next/server', () => ({ after: () => { throw new Error('outside a request') } }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => { throw new Error('tests pass their own db') } }))
const { sendEmail, emailProvider, parseFrom, zeptoUrl } = await import('@/lib/email/send')
const { later, notifyNewEnquiry, notifyReply, loginCode } = await import('@/lib/email/alerts')

const email = { subject: 's', html: '<p>h</p>', text: 'h' }
const env = { ...process.env }
afterEach(() => { process.env = { ...env }; vi.restoreAllMocks(); vi.unstubAllGlobals() })

describe('sending', () => {
  it('is off unless EMAIL_PROVIDER says otherwise, and sends nothing then', async () => {
    delete process.env.EMAIL_PROVIDER
    const f = vi.fn(); vi.stubGlobal('fetch', f)
    expect(emailProvider()).toBe('off')
    expect(await sendEmail('a@x.co', email)).toBe(false)
    process.env.EMAIL_PROVIDER = 'something-else'
    expect(emailProvider()).toBe('off')
    expect(f).not.toHaveBeenCalled()
  })
  it('"log" only writes the recipient and subject to the log', async () => {
    process.env.EMAIL_PROVIDER = 'log'
    const info = vi.spyOn(console, 'info').mockImplementation(() => {})
    expect(await sendEmail('a@x.co', email)).toBe(true)
    expect(info.mock.calls[0][0]).toContain('to=a@x.co')
    expect(info.mock.calls[0][0]).not.toContain('<p>')
  })
  it('"resend" posts the email, and a failure never throws', async () => {
    process.env.EMAIL_PROVIDER = 'resend'; process.env.RESEND_API_KEY = 'k'; process.env.EMAIL_FROM = 'UK <a@uk.co>'
    const f = vi.fn().mockResolvedValue({ ok: true }); vi.stubGlobal('fetch', f)
    expect(await sendEmail('a@x.co', email)).toBe(true)
    const body = JSON.parse(f.mock.calls[0][1].body)
    expect(body).toMatchObject({ from: 'UK <a@uk.co>', to: ['a@x.co'], subject: 's', text: 'h' })
    vi.spyOn(console, 'error').mockImplementation(() => {})
    f.mockResolvedValue({ ok: false, status: 500 })
    expect(await sendEmail('a@x.co', email)).toBe(false)
    f.mockRejectedValue(new Error('network'))
    expect(await sendEmail('a@x.co', email)).toBe(false)
    delete process.env.RESEND_API_KEY
    expect(await sendEmail('a@x.co', email)).toBe(false)
  })
  it('"zeptomail" posts the email to ZeptoMail with the token, and a failure never throws', async () => {
    process.env.EMAIL_PROVIDER = 'zeptomail'; process.env.ZEPTOMAIL_TOKEN = 'tok'; process.env.EMAIL_FROM = 'UK Enterprises <alerts@uk.co>'
    const f = vi.fn().mockResolvedValue({ ok: true }); vi.stubGlobal('fetch', f)
    expect(emailProvider()).toBe('zeptomail')
    expect(await sendEmail('a@x.co', email)).toBe(true)
    const [url, init] = f.mock.calls[0]
    expect(url).toBe('https://api.zeptomail.com/v1.1/email')
    expect(init.method).toBe('POST')
    expect(init.headers.Authorization).toBe('Zoho-enczapikey tok')
    expect(JSON.parse(init.body)).toEqual({
      from: { address: 'alerts@uk.co', name: 'UK Enterprises' },
      to: [{ email_address: { address: 'a@x.co' } }],
      subject: 's', htmlbody: '<p>h</p>', textbody: 'h',
    })
    vi.spyOn(console, 'error').mockImplementation(() => {})
    f.mockResolvedValue({ ok: false, status: 401 })
    expect(await sendEmail('a@x.co', email)).toBe(false)
    f.mockRejectedValue(new Error('network'))
    expect(await sendEmail('a@x.co', email)).toBe(false)
  })
  it('"zeptomail" takes the token with or without its prefix, and the account\'s own api host', async () => {
    process.env.EMAIL_PROVIDER = 'zeptomail'; process.env.EMAIL_FROM = 'alerts@uk.co'
    process.env.ZEPTOMAIL_TOKEN = 'Zoho-enczapikey  tok2'; process.env.ZEPTOMAIL_HOST = 'api.zeptomail.in'
    const f = vi.fn().mockResolvedValue({ ok: true }); vi.stubGlobal('fetch', f)
    expect(await sendEmail('a@x.co', email)).toBe(true)
    expect(f.mock.calls[0][0]).toBe('https://api.zeptomail.in/v1.1/email')
    expect(f.mock.calls[0][1].headers.Authorization).toBe('Zoho-enczapikey tok2')
    expect(JSON.parse(f.mock.calls[0][1].body).from).toEqual({ address: 'alerts@uk.co' })
  })
  it('"zeptomail" never sends the token to another host, and sends nothing without a token or sender', async () => {
    process.env.EMAIL_PROVIDER = 'zeptomail'; process.env.ZEPTOMAIL_TOKEN = 'tok'; process.env.EMAIL_FROM = 'alerts@uk.co'
    const f = vi.fn().mockResolvedValue({ ok: true }); vi.stubGlobal('fetch', f)
    vi.spyOn(console, 'error').mockImplementation(() => {})
    for (const h of ['evil.example', 'api.zeptomail.com.evil.example', 'https://api.zeptomail.com', 'api.zeptomail.com/x']) {
      process.env.ZEPTOMAIL_HOST = h
      expect(zeptoUrl()).toBeNull()
      expect(await sendEmail('a@x.co', email)).toBe(false)
    }
    delete process.env.ZEPTOMAIL_HOST
    delete process.env.ZEPTOMAIL_TOKEN
    expect(await sendEmail('a@x.co', email)).toBe(false)
    process.env.ZEPTOMAIL_TOKEN = 'tok'; delete process.env.EMAIL_FROM
    expect(await sendEmail('a@x.co', email)).toBe(false)
    expect(f).not.toHaveBeenCalled()
  })
  it('parseFrom reads a sender with or without a name', () => {
    expect(parseFrom('UK Enterprises <alerts@uk.co>')).toEqual({ address: 'alerts@uk.co', name: 'UK Enterprises' })
    expect(parseFrom('"UK Enterprises" <alerts@uk.co>')).toEqual({ address: 'alerts@uk.co', name: 'UK Enterprises' })
    expect(parseFrom(' alerts@uk.co ')).toEqual({ address: 'alerts@uk.co' })
  })
  it('later() does nothing at all while email is off', () => {
    delete process.env.EMAIL_PROVIDER
    const job = vi.fn().mockResolvedValue(0)
    later(job)
    expect(job).not.toHaveBeenCalled()
  })
  it('later() runs the job when on, and a failing job is only logged', async () => {
    process.env.EMAIL_PROVIDER = 'log'
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    later(() => Promise.reject(new Error('boom')))
    await new Promise((r) => setTimeout(r, 0))
    expect(err).toHaveBeenCalled()
  })
})

// A small stand-in for the admin client: enough of from()/select()/eq() and auth.admin for the alerts.
type Row = Record<string, unknown>
function fakeDb(o: { enquiry: Row | null; profiles: Row[]; users: Record<string, { email: string; email_confirmed_at?: string | null }> }) {
  const generateLink = vi.fn(async ({ email }: { email: string }) => ({ data: { properties: { email_otp: `code-for-${email}` } }, error: null }))
  const from = (table: string) => {
    const filters: [string, unknown][] = []
    const q: Record<string, unknown> = {
      select: () => q,
      eq: (k: string, v: unknown) => { filters.push([k, v]); return q },
      order: () => q,
      limit: () => (table === 'profiles' ? Promise.resolve({ data: o.profiles.filter((p) => filters.every(([k, v]) => p[k] === v)) }) : q),
      maybeSingle: async () => {
        if (table === 'enquiries') return { data: o.enquiry }
        if (table === 'profiles') return { data: o.profiles.find((p) => filters.every(([k, v]) => p[k] === v)) ?? null }
        return { data: null }
      },
    }
    return q
  }
  const db = {
    from,
    auth: { admin: {
      generateLink,
      getUserById: async (id: string) => ({ data: { user: o.users[id] ? { id, ...o.users[id] } : null } }),
    } },
  }
  return { db: db as never, generateLink }
}

const profiles = [
  { id: 'admin1', role: 'admin', status: 'approved', full_name: 'Kay Admin' },
  { id: 'seller1', role: 'seller', status: 'approved', full_name: 'Sam Seller' },
  { id: 'buyer1', role: 'buyer', status: 'approved', full_name: 'Bea Buyer' },
]
const users = {
  admin1: { email: 'admin@uk.co', email_confirmed_at: '2026-01-01' },
  seller1: { email: 'seller@uk.co', email_confirmed_at: '2026-01-01' },
  buyer1: { email: 'buyer@uk.co', email_confirmed_at: '2026-01-01' },
}
const stone = { title: 'Ruby', carat: 1, price_inr: 1000, seller_id: 'seller1' }

describe('alerts', () => {
  let sent: { to: string; subject: string; html: string }[]
  beforeEach(() => {
    process.env.EMAIL_PROVIDER = 'resend'; process.env.RESEND_API_KEY = 'k'; process.env.EMAIL_FROM = 'a@uk.co'
    process.env.NEXT_PUBLIC_SITE_URL = 'https://uk.example'
    sent = []
    vi.stubGlobal('fetch', vi.fn(async (_u: string, init: { body: string }) => {
      const b = JSON.parse(init.body); sent.push({ to: b.to[0], subject: b.subject, html: b.html }); return { ok: true }
    }))
  })

  it('a new enquiry reaches the admins and the seller, each with their own username and code; the buyer gets nothing and no code is made for them', async () => {
    const { db, generateLink } = fakeDb({ enquiry: { id: 'e1', kind: 'enquiry', message: 'Price?', admin_reply: null, buyer_id: 'buyer1', created_at: '2026-12-17T05:00:00Z', stone }, profiles, users })
    expect(await notifyNewEnquiry('e1', db)).toBe(2)
    expect(sent.map((s) => s.to).sort()).toEqual(['admin@uk.co', 'seller@uk.co'])
    const seller = sent.find((s) => s.to === 'seller@uk.co')!
    expect(seller.html).toContain('code-for-seller@uk.co')
    expect(seller.html).not.toContain('buyer@uk.co')
    expect(sent.find((s) => s.to === 'admin@uk.co')!.html).toContain('buyer@uk.co')
    expect(generateLink.mock.calls.map((c) => c[0].email)).not.toContain('buyer@uk.co')
  })
  it('a reservation also sends the buyer a receipt with their code', async () => {
    const { db } = fakeDb({ enquiry: { id: 'e1', kind: 'reservation', message: 'Reserved', admin_reply: null, buyer_id: 'buyer1', created_at: '2026-12-17T05:00:00Z', stone }, profiles, users })
    expect(await notifyNewEnquiry('e1', db)).toBe(3)
    expect(sent.find((s) => s.to === 'buyer@uk.co')!.html).toContain('code-for-buyer@uk.co')
  })
  it('an admin who is also the seller gets one email, not two', async () => {
    const { db } = fakeDb({ enquiry: { id: 'e1', kind: 'enquiry', message: 'm', admin_reply: null, buyer_id: 'buyer1', created_at: '2026-12-17T05:00:00Z', stone: { ...stone, seller_id: 'admin1' } }, profiles, users })
    expect(await notifyNewEnquiry('e1', db)).toBe(1)
  })
  it('a reply reaches the buyer with the reply text', async () => {
    const { db } = fakeDb({ enquiry: { id: 'e1', kind: 'enquiry', message: 'm', admin_reply: 'Still available', buyer_id: 'buyer1', created_at: '2026-12-17T05:00:00Z', stone }, profiles, users })
    expect(await notifyReply('e1', db)).toBe(1)
    expect(sent[0]).toMatchObject({ to: 'buyer@uk.co' })
    expect(sent[0].html).toContain('Still available')
  })
  it('no login code for an unconfirmed account, or when EMAIL_LOGIN_CODES=off', async () => {
    const { db, generateLink } = fakeDb({ enquiry: null, profiles, users })
    expect(await loginCode(db, 'a@x.co', false)).toBeNull()
    process.env.EMAIL_LOGIN_CODES = 'off'
    expect(await loginCode(db, 'a@x.co', true)).toBeNull()
    expect(generateLink).not.toHaveBeenCalled()
  })
})
