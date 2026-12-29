import { createHmac } from 'node:crypto'
import { afterEach, describe, expect, it, vi } from 'vitest'

// The webhook route and the pay action, with online payments switched off (as shipped) and on with fake keys.
const rpc = vi.fn(async () => ({ data: 'paid', error: null }))
const adminClient = vi.fn(() => ({ rpc }))
vi.mock('next/cache', () => ({ revalidatePath: () => {} }))
vi.mock('@/lib/accounts/auth', () => ({ requireRole: async () => ({ id: 'buyer-1' }) }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => adminClient() }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => { throw new Error('the database should not be asked') } }))
const { POST } = await import('@/app/api/payments/razorpay/route')
const { startOnlinePayment } = await import('@/app/pay/[orderId]/actions')

const OID = '11111111-1111-4111-8111-111111111111'
const body = JSON.stringify({
  event: 'payment_link.paid',
  payload: { payment_link: { entity: { id: 'plink_1' } }, payment: { entity: { id: 'pay_1', amount: 100, currency: 'INR', status: 'captured' } } },
})
const req = (b: string, sig: string | null) => new Request('https://uke.example/api/payments/razorpay', {
  method: 'POST', body: b, headers: sig === null ? {} : { 'x-razorpay-signature': sig },
})
const switchOn = () => {
  vi.stubEnv('ONLINE_PAYMENTS', 'on')
  vi.stubEnv('RAZORPAY_KEY_ID', 'rzp_test_abc123')
  vi.stubEnv('RAZORPAY_KEY_SECRET', 'secret')
  vi.stubEnv('RAZORPAY_WEBHOOK_SECRET', 'whsec')
}

afterEach(() => { vi.unstubAllEnvs(); rpc.mockClear(); adminClient.mockClear() })

describe('webhook route', () => {
  it('answers 404 while online payments are off, without touching the database', async () => {
    vi.stubEnv('ONLINE_PAYMENTS', '')
    const r = await POST(req(body, createHmac('sha256', 'whsec').update(body).digest('hex')))
    expect(r.status).toBe(404)
    expect(adminClient).not.toHaveBeenCalled()
  })
  it('answers 401 to an unsigned or wrongly signed body', async () => {
    switchOn()
    expect((await POST(req(body, null))).status).toBe(401)
    expect((await POST(req(body, createHmac('sha256', 'guess').update(body).digest('hex')))).status).toBe(401)
    expect(adminClient).not.toHaveBeenCalled()
  })
  it('records a signed payment', async () => {
    switchOn()
    expect((await POST(req(body, createHmac('sha256', 'whsec').update(body).digest('hex')))).status).toBe(200)
    expect(rpc).toHaveBeenCalledWith('record_online_payment', expect.objectContaining({ p_link_id: 'plink_1', p_payment_id: 'pay_1' }))
  })
  it('refuses a request that says it is over 64 KB without reading it', async () => {
    switchOn()
    const r = req(body, 'x')
    r.headers.set('content-length', '70000')
    const read = vi.spyOn(r, 'text')
    expect((await POST(r)).status).toBe(413)
    expect(read).not.toHaveBeenCalled()
  })
  it('refuses a body over 64 KB', async () => {
    switchOn()
    const big = 'x'.repeat(70_000)
    expect((await POST(req(big, createHmac('sha256', 'whsec').update(big).digest('hex')))).status).toBe(413)
  })
})

describe('pay action, online', () => {
  it('says online payment is not available while it is switched off, without asking the database', async () => {
    vi.stubEnv('ONLINE_PAYMENTS', '')
    expect(await startOnlinePayment(OID)).toEqual({ error: expect.stringContaining('not available') })
  })
  it('refuses a malformed order id', async () => {
    switchOn()
    expect(await startOnlinePayment('../x')).toEqual({ error: expect.stringContaining('can no longer be paid') })
  })
})
