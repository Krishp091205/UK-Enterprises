import { createHmac } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import { closeLinksBeforeCancel, handleWebhookCore, startOnlinePaymentCore } from '@/lib/payments/online'
import {
  closePaymentLink, createPaymentLink, isProviderUrl, parseWebhook, razorpayConfig, verifyWebhookSignature, type RazorpayConfig,
} from '@/lib/payments/razorpay'

// Online payments (24 Dec): built, switched off by default. Fake keys only; nothing here talks to Razorpay.
const CFG: RazorpayConfig = { keyId: 'rzp_test_abc123', keySecret: 'secret', webhookSecret: 'whsec' }
const OID = '11111111-1111-4111-8111-111111111111'
const NOW = new Date('2026-12-24T10:00:00Z')
const sign = (body: string, secret = CFG.webhookSecret) => createHmac('sha256', secret).update(body).digest('hex')

describe('online payments are off unless switched on', () => {
  const on = { ONLINE_PAYMENTS: 'on', RAZORPAY_KEY_ID: 'rzp_test_abc123', RAZORPAY_KEY_SECRET: 's', RAZORPAY_WEBHOOK_SECRET: 'w' }
  it('is off with nothing set, which is how the site ships', () => {
    expect(razorpayConfig({})).toBeNull()
  })
  it('is off unless ONLINE_PAYMENTS is exactly "on" and all three keys are set', () => {
    for (const flag of [undefined, '', 'true', 'ON', '1', 'yes']) expect(razorpayConfig({ ...on, ONLINE_PAYMENTS: flag })).toBeNull()
    for (const k of ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'RAZORPAY_WEBHOOK_SECRET']) {
      expect(razorpayConfig({ ...on, [k]: '' })).toBeNull()
      expect(razorpayConfig({ ...on, [k]: '  ' })).toBeNull()
    }
    for (const id of ['abc', 'rzp_abc', 'rzp_test_', 'rzp_test_a b']) expect(razorpayConfig({ ...on, RAZORPAY_KEY_ID: id })).toBeNull()
  })
  it('is on with the flag and all keys', () => {
    expect(razorpayConfig(on)).toEqual({ keyId: 'rzp_test_abc123', keySecret: 's', webhookSecret: 'w' })
  })
})

describe('payment page links', () => {
  it('only sends buyers to Razorpay\'s own https pages', () => {
    for (const u of ['https://rzp.io/i/abc', 'https://razorpay.com/payment-link/x', 'https://pages.razorpay.com/x']) expect(isProviderUrl(u)).toBe(true)
    for (const u of ['http://rzp.io/i/abc', 'https://evil.com/rzp.io', 'https://rzp.io.evil.com/x', 'https://razorpay.com.evil.com',
      'https://evilrazorpay.com/x', 'https://user:pw@rzp.io/x', 'https://rzp.io:8443/x', 'javascript:alert(1)', '', 'not a url']) {
      expect(isProviderUrl(u), u).toBe(false)
    }
  })
})

describe('webhook signature', () => {
  const body = '{"event":"payment_link.paid"}'
  it('accepts the body signed with the webhook secret', () => {
    expect(verifyWebhookSignature(body, sign(body), 'whsec')).toBe(true)
    expect(verifyWebhookSignature(body, sign(body).toUpperCase(), 'whsec')).toBe(true)
  })
  it('refuses a changed body, another secret, a missing, cut short or non-hex signature', () => {
    expect(verifyWebhookSignature(body + ' ', sign(body), 'whsec')).toBe(false)
    expect(verifyWebhookSignature(body, sign(body, 'other'), 'whsec')).toBe(false)
    for (const s of [null, '', sign(body).slice(0, 10), 'zz' + sign(body).slice(2), sign(body) + '00']) {
      expect(verifyWebhookSignature(body, s, 'whsec')).toBe(false)
    }
  })
})

const paidEvent = (over: Record<string, unknown> = {}) => JSON.stringify({
  event: 'payment_link.paid',
  payload: {
    payment_link: { entity: { id: 'plink_1', status: 'paid' } },
    payment: { entity: { id: 'pay_1', amount: 500000, currency: 'INR', status: 'captured', ...over } },
  },
})

describe('webhook events', () => {
  it('reads a captured payment on a link', () => {
    expect(parseWebhook(paidEvent())).toEqual({ kind: 'paid', linkId: 'plink_1', paymentId: 'pay_1', amountPaise: 500000, currency: 'INR' })
  })
  it('reads an expired or cancelled link', () => {
    for (const status of ['expired', 'cancelled'] as const) {
      expect(parseWebhook(JSON.stringify({ event: `payment_link.${status}`, payload: { payment_link: { entity: { id: 'plink_2' } } } })))
        .toEqual({ kind: 'closed', linkId: 'plink_2', status })
    }
  })
  it('ignores payments not captured, other events, odd amounts and junk', () => {
    expect(parseWebhook(paidEvent({ status: 'authorized' }))).toEqual({ kind: 'ignored' })
    expect(parseWebhook(paidEvent({ amount: '500000' }))).toEqual({ kind: 'ignored' })
    expect(parseWebhook(paidEvent({ amount: 1.5 }))).toEqual({ kind: 'ignored' })
    expect(parseWebhook(paidEvent({ id: 5 }))).toEqual({ kind: 'ignored' })
    for (const b of ['', 'not json', 'null', '[]', '{"event":"payment.captured"}', JSON.stringify({ event: 'refund.created', payload: { payment_link: { entity: { id: 'plink_1' } } } })]) {
      expect(parseWebhook(b), b).toEqual({ kind: 'ignored' })
    }
  })
})

function fakeFetch(reply: { ok?: boolean; status?: number; json?: unknown }) {
  const calls: { url: string; init: RequestInit }[] = []
  const f = (async (url: string, init: RequestInit) => {
    calls.push({ url, init })
    return { ok: reply.ok ?? true, status: reply.status ?? 200, json: async () => reply.json } as Response
  }) as unknown as typeof fetch
  return { f, calls }
}

describe('creating a payment link', () => {
  const input = { orderId: OID, amountInr: 5000, callbackUrl: `https://uke.example/pay/${OID}` }
  it('asks Razorpay for a whole-order INR link in paise, with no part payments', async () => {
    const { f, calls } = fakeFetch({ json: { id: 'plink_1', short_url: 'https://rzp.io/i/abc' } })
    const link = await createPaymentLink(CFG, input, f, NOW)
    expect(link).toEqual({ id: 'plink_1', url: 'https://rzp.io/i/abc', expiresAt: new Date('2026-12-25T10:00:00Z') })
    expect(calls).toHaveLength(1)
    expect(calls[0].url).toBe('https://api.razorpay.com/v1/payment_links')
    expect(calls[0].init.method).toBe('POST')
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe(`Basic ${Buffer.from('rzp_test_abc123:secret').toString('base64')}`)
    const body = JSON.parse(String(calls[0].init.body))
    expect(body).toMatchObject({ amount: 500000, currency: 'INR', accept_partial: false, callback_url: input.callbackUrl, callback_method: 'get', notes: { order_id: OID } })
    expect(body.expire_by).toBe(Math.floor(Date.parse('2026-12-25T10:00:00Z') / 1000))
    expect(body.reference_id.length).toBeLessThanOrEqual(40)
  })
  it('makes a new reference for every link (Razorpay refuses a repeated one)', async () => {
    const { f, calls } = fakeFetch({ json: { id: 'plink_1', short_url: 'https://rzp.io/i/abc' } })
    await createPaymentLink(CFG, input, f, NOW)
    await createPaymentLink(CFG, input, f, NOW)
    const refs = calls.map((c) => JSON.parse(String(c.init.body)).reference_id)
    expect(refs[0]).not.toBe(refs[1])
  })
  it('throws on a refusal, a reply it cannot read, or a link to another site', async () => {
    await expect(createPaymentLink(CFG, input, fakeFetch({ ok: false, status: 401 }).f, NOW)).rejects.toThrow('refused')
    await expect(createPaymentLink(CFG, input, fakeFetch({ json: {} }).f, NOW)).rejects.toThrow('not understood')
    await expect(createPaymentLink(CFG, input, fakeFetch({ json: { id: 'plink_1', short_url: 'https://evil.com/x' } }).f, NOW)).rejects.toThrow('not understood')
  })
  it('never asks Razorpay for an amount that is not whole rupees', async () => {
    for (const amountInr of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      const { f, calls } = fakeFetch({ json: {} })
      await expect(createPaymentLink(CFG, { ...input, amountInr }, f, NOW)).rejects.toThrow('bad amount')
      expect(calls).toHaveLength(0)
    }
  })
})

// A small stand-in for the Supabase query builder: each table answers from `answers`, and every call is recorded.
type Answer = { data?: unknown; error?: { message: string; code?: string } | null }
function fakeDb(answers: Record<string, Answer | ((op: string) => Answer)>) {
  const log: { table: string; op: string; args: unknown[] }[] = []
  const db = {
    from(table: string) {
      let op = 'select'
      const q: Record<string, unknown> = {}
      const answer = () => {
        const a = answers[`${table}.${op}`] ?? answers[table]
        const r = typeof a === 'function' ? a(op) : a
        return { data: r?.data ?? null, error: r?.error ?? null }
      }
      for (const m of ['select', 'eq', 'in', 'limit', 'gt', 'update', 'insert']) {
        q[m] = (...args: unknown[]) => {
          if (m === 'update' || m === 'insert') op = m
          log.push({ table, op: m, args })
          return q
        }
      }
      q.maybeSingle = async () => answer()
      q.then = (res: (v: unknown) => void) => res(answer())
      return q
    },
    rpc: vi.fn(async () => ({ data: null, error: null })),
  }
  return { db: db as never, log, rpc: db.rpc }
}

const openSettings = { 'payment_settings': { data: { demo_checkout: false, online_checkout: true } } }
const awaitingOrder = { 'buyer_orders': { data: { id: OID, amount_inr: 5000, status: 'awaiting_payment' } } }
const okLink = () => fakeFetch({ json: { id: 'plink_9', short_url: 'https://rzp.io/i/new' } })

describe('starting an online payment', () => {
  const base = (db: never, svc: never, f = okLink().f) => ({ db, svc, cfg: CFG, buyerId: 'buyer-1', orderId: OID, siteUrl: 'https://uke.example/', fetchImpl: f, now: NOW })

  it('says online payment is off, and reads nothing, while the server keys are not set', async () => {
    const { db, log } = fakeDb({})
    expect(await startOnlinePaymentCore({ ...base(db, db), cfg: null })).toEqual({ error: expect.stringContaining('not available') })
    expect(log).toHaveLength(0)
  })
  it('says online payment is off while the database switch is off, or the setting cannot be read', async () => {
    for (const s of [{ data: { demo_checkout: true, online_checkout: false } }, { data: { demo_checkout: true } }, { data: null, error: { message: 'x' } }]) {
      const { db } = fakeDb({ payment_settings: s })
      const { f, calls } = okLink()
      expect(await startOnlinePaymentCore(base(db, db, f))).toEqual({ error: expect.stringContaining('not available') })
      expect(calls).toHaveLength(0)
    }
  })
  it('refuses an order that is missing, not the buyer\'s, or no longer awaiting payment', async () => {
    for (const o of [{ data: null }, { data: { id: OID, amount_inr: 5000, status: 'paid' } }, { data: { id: OID, amount_inr: 0, status: 'awaiting_payment' } }]) {
      const { db } = fakeDb({ ...openSettings, buyer_orders: o })
      const { f, calls } = okLink()
      expect(await startOnlinePaymentCore(base(db, db, f))).toEqual({ error: expect.stringContaining('can no longer be paid') })
      expect(calls).toHaveLength(0)
    }
  })
  it('says the payment has arrived when the order was already paid online', async () => {
    const { db } = fakeDb({ ...openSettings, ...awaitingOrder })
    const { db: svc } = fakeDb({ online_payments: { data: [{ id: 'p1', status: 'paid', link_url: 'https://rzp.io/i/old', amount_inr: 5000, expires_at: '2026-12-25T00:00:00Z' }] } })
    expect(await startOnlinePaymentCore(base(db, svc))).toEqual({ error: expect.stringContaining('has arrived') })
  })
  it('reuses an open link with time left instead of making a second one', async () => {
    const { db } = fakeDb({ ...openSettings, ...awaitingOrder })
    const { db: svc, log } = fakeDb({ online_payments: { data: [{ id: 'p1', status: 'created', link_url: 'https://rzp.io/i/old', amount_inr: 5000, expires_at: '2026-12-25T00:00:00Z' }] } })
    const { f, calls } = okLink()
    expect(await startOnlinePaymentCore(base(db, svc, f))).toEqual({ url: 'https://rzp.io/i/old' })
    expect(calls).toHaveLength(0)
    expect(log.some((l) => l.op === 'insert' || l.op === 'update')).toBe(false)
  })
  it('closes an open link that is about to run out or has another amount, then makes a new one', async () => {
    for (const old of [{ amount_inr: 5000, expires_at: '2026-12-24T10:10:00Z' }, { amount_inr: 4000, expires_at: '2026-12-25T00:00:00Z' }]) {
      const { db } = fakeDb({ ...openSettings, ...awaitingOrder })
      const { db: svc, log } = fakeDb({ online_payments: { data: [{ id: 'p1', link_id: 'plink_old', status: 'created', link_url: 'https://rzp.io/i/old', ...old }] } })
      const { f, calls } = okLink()
      expect(await startOnlinePaymentCore(base(db, svc, f))).toEqual({ url: 'https://rzp.io/i/new' })
      // the old link is cancelled on Razorpay before the new one is made, so the buyer cannot pay both
      expect(calls.map((c) => c.url)).toEqual(['https://api.razorpay.com/v1/payment_links/plink_old/cancel', 'https://api.razorpay.com/v1/payment_links'])
      expect(log.find((l) => l.op === 'update')?.args[0]).toEqual({ status: 'cancelled' })
      expect(log.find((l) => l.op === 'insert')).toBeDefined()
    }
  })
  it('makes a link for the order amount and records it for this buyer', async () => {
    const { db } = fakeDb({ ...openSettings, ...awaitingOrder })
    const { db: svc, log } = fakeDb({ online_payments: { data: [] } })
    const { f, calls } = okLink()
    expect(await startOnlinePaymentCore(base(db, svc, f))).toEqual({ url: 'https://rzp.io/i/new' })
    expect(JSON.parse(String(calls[0].init.body))).toMatchObject({ amount: 500000, callback_url: `https://uke.example/pay/${OID}` })
    expect(log.find((l) => l.op === 'insert')?.args[0]).toEqual({
      order_id: OID, buyer_id: 'buyer-1', link_id: 'plink_9', link_url: 'https://rzp.io/i/new', amount_inr: 5000, expires_at: '2026-12-25T10:00:00.000Z',
    })
  })
  it('says try again, and records nothing, when Razorpay refuses or the database fails', async () => {
    const { db } = fakeDb({ ...openSettings, ...awaitingOrder })
    const { db: svc, log } = fakeDb({ online_payments: { data: [] } })
    expect(await startOnlinePaymentCore(base(db, svc, fakeFetch({ ok: false, status: 500 }).f))).toEqual({ error: expect.stringContaining('Try again') })
    expect(log.some((l) => l.op === 'insert')).toBe(false)
    const { db: broken } = fakeDb({ online_payments: { error: { message: 'timeout' } } })
    expect(await startOnlinePaymentCore(base(db, broken))).toEqual({ error: expect.stringContaining('Try again') })
  })
  it('sends the buyer to the other tab\'s link when two tabs start at once', async () => {
    const { db } = fakeDb({ ...openSettings, ...awaitingOrder })
    let reads = 0
    const { db: svc } = fakeDb({
      online_payments: (op) => op === 'insert'
        ? { error: { message: 'duplicate key', code: '23505' } }
        : reads++ === 0 ? { data: [] } : { data: { link_url: 'https://rzp.io/i/other' } },
    })
    expect(await startOnlinePaymentCore(base(db, svc))).toEqual({ url: 'https://rzp.io/i/other' })
  })
})

describe('the webhook', () => {
  const hook = (rawBody: string, signature: string | null, cfg: RazorpayConfig | null = CFG) => {
    const { db, rpc } = fakeDb({})
    const svc = vi.fn(() => db)
    return { run: () => handleWebhookCore({ svc, cfg, rawBody, signature }), svc, rpc }
  }
  it('answers 404 and touches nothing while online payments are off', async () => {
    const h = hook(paidEvent(), sign(paidEvent()), null)
    expect(await h.run()).toBe(404)
    expect(h.svc).not.toHaveBeenCalled()
  })
  it('answers 401 and touches nothing for a body that is not signed with the webhook secret', async () => {
    for (const s of [null, '', sign(paidEvent(), 'other'), sign(paidEvent() + 'x')]) {
      const h = hook(paidEvent(), s)
      expect(await h.run()).toBe(401)
      expect(h.svc).not.toHaveBeenCalled()
    }
  })
  it('records a signed, captured payment with its amount and currency, for the admin to confirm', async () => {
    const h = hook(paidEvent(), sign(paidEvent()))
    expect(await h.run()).toBe(200)
    expect(h.rpc).toHaveBeenCalledWith('record_online_payment', { p_link_id: 'plink_1', p_payment_id: 'pay_1', p_amount_paise: 500000, p_currency: 'INR' })
    expect(h.rpc).toHaveBeenCalledTimes(1) // only records the payment: never marks the order paid itself
  })
  it('closes an expired or cancelled link', async () => {
    const body = JSON.stringify({ event: 'payment_link.expired', payload: { payment_link: { entity: { id: 'plink_2' } } } })
    const h = hook(body, sign(body))
    expect(await h.run()).toBe(200)
    expect(h.rpc).toHaveBeenCalledWith('close_online_payment', { p_link_id: 'plink_2', p_status: 'expired' })
  })
  it('answers 200 to signed events it does not use, so they are not resent', async () => {
    const body = JSON.stringify({ event: 'refund.created' })
    const h = hook(body, sign(body))
    expect(await h.run()).toBe(200)
    expect(h.svc).not.toHaveBeenCalled()
  })
  it('answers 200 for a link the site never made, and 500 on a database fault so the provider tries again', async () => {
    const { db: unknownDb } = fakeDb({})
    ;(unknownDb as unknown as { rpc: unknown }).rpc = async () => ({ data: null, error: { message: 'unknown payment link' } })
    expect(await handleWebhookCore({ svc: () => unknownDb, cfg: CFG, rawBody: paidEvent(), signature: sign(paidEvent()) })).toBe(200)
    const { db: downDb } = fakeDb({})
    ;(downDb as unknown as { rpc: unknown }).rpc = async () => ({ data: null, error: { message: 'fetch failed' } })
    expect(await handleWebhookCore({ svc: () => downDb, cfg: CFG, rawBody: paidEvent(), signature: sign(paidEvent()) })).toBe(500)
  })
})

// 25 Dec break-and-recheck: gaps the code breaks found, and the fixes for a buyer paying twice or paying a
// cancelled order.
function scriptedFetch(replies: { ok?: boolean; status?: number; json?: unknown; throws?: boolean }[]) {
  const calls: { url: string; method?: string }[] = []
  const f = (async (url: string, init: RequestInit) => {
    calls.push({ url, method: init.method })
    const r = replies[Math.min(calls.length - 1, replies.length - 1)]
    if (r.throws) throw new Error('network down')
    return { ok: r.ok ?? true, status: r.status ?? 200, json: async () => r.json } as Response
  }) as unknown as typeof fetch
  return { f, calls }
}

describe('cancelling a payment link on Razorpay', () => {
  it('cancels the link and says it is closed', async () => {
    const { f, calls } = scriptedFetch([{ json: {} }])
    expect(await closePaymentLink(CFG, 'plink_old', f)).toBe('closed')
    expect(calls).toEqual([{ url: 'https://api.razorpay.com/v1/payment_links/plink_old/cancel', method: 'POST' }])
  })
  it('when Razorpay refuses, reads the link back: paid, already closed, or a fault', async () => {
    expect(await closePaymentLink(CFG, 'plink_a', scriptedFetch([{ ok: false, status: 400 }, { json: { status: 'paid' } }]).f)).toBe('paid')
    for (const status of ['expired', 'cancelled']) {
      expect(await closePaymentLink(CFG, 'plink_a', scriptedFetch([{ ok: false, status: 400 }, { json: { status } }]).f)).toBe('closed')
    }
    for (const back of [{ json: { status: 'created' } }, { json: {} }, { ok: false, status: 500 }]) {
      expect(await closePaymentLink(CFG, 'plink_a', scriptedFetch([{ ok: false, status: 400 }, back]).f)).toBe('fault')
    }
    expect(await closePaymentLink(CFG, 'plink_a', scriptedFetch([{ throws: true }]).f)).toBe('fault')
  })
  it('never calls Razorpay with a link id that is not one of its own', async () => {
    for (const id of ['', '../orders', 'plink_a/b', 'plink_a?x=1', 'other_1']) {
      const { f, calls } = scriptedFetch([{ json: {} }])
      expect(await closePaymentLink(CFG, id, f), id).toBe('fault')
      expect(calls).toHaveLength(0)
    }
  })
})

describe('starting an online payment, 25 Dec checks', () => {
  const base = (db: never, svc: never, f = okLink().f) => ({ db, svc, cfg: CFG, buyerId: 'buyer-1', orderId: OID, siteUrl: 'https://uke.example', fetchImpl: f, now: NOW })
  const openRow = (over: Record<string, unknown> = {}) => ({ id: 'p1', link_id: 'plink_old', status: 'created', link_url: 'https://rzp.io/i/old', amount_inr: 5000, expires_at: '2026-12-25T00:00:00Z', ...over })

  it('is off, and asks Razorpay nothing, when the site address is missing or not a web address', async () => {
    for (const siteUrl of ['', '/pay', 'uke.example', 'javascript:x']) {
      const { db, log } = fakeDb({ ...openSettings, ...awaitingOrder })
      const { f, calls } = okLink()
      expect(await startOnlinePaymentCore({ ...base(db, db, f), siteUrl }), siteUrl).toEqual({ error: expect.stringContaining('not available') })
      expect(calls).toHaveLength(0)
      expect(log).toHaveLength(0)
    }
  })
  it('makes no new link once a payment arrived, whatever amount it was', async () => {
    for (const status of ['paid', 'amount_mismatch', 'duplicate']) {
      const { db } = fakeDb({ ...openSettings, ...awaitingOrder })
      const { db: svc } = fakeDb({ online_payments: { data: [openRow({ status })] } })
      const { f, calls } = okLink()
      expect(await startOnlinePaymentCore(base(db, svc, f)), status).toEqual({ error: expect.stringContaining('has arrived') })
      expect(calls).toHaveLength(0)
    }
  })
  it('makes a new link instead of reusing a stored one that does not point at Razorpay', async () => {
    const { db } = fakeDb({ ...openSettings, ...awaitingOrder })
    const { db: svc, log } = fakeDb({ online_payments: { data: [openRow({ link_url: 'https://evil.example/pay' })] } })
    expect(await startOnlinePaymentCore(base(db, svc))).toEqual({ url: 'https://rzp.io/i/new' })
    expect(log.find((l) => l.op === 'insert')).toBeDefined()
  })
  it('says the payment arrived, and makes no new link, when the old link was paid just now', async () => {
    const { db } = fakeDb({ ...openSettings, ...awaitingOrder })
    const { db: svc, log } = fakeDb({ online_payments: { data: [openRow({ amount_inr: 4000 })] } })
    const { f, calls } = scriptedFetch([{ ok: false, status: 400 }, { json: { status: 'paid' } }])
    expect(await startOnlinePaymentCore(base(db, svc, f))).toEqual({ error: expect.stringContaining('has arrived') })
    expect(calls).toHaveLength(2)
    expect(log.some((l) => l.op === 'insert' || l.op === 'update')).toBe(false)
  })
  it('says try again, and changes nothing, when the old link cannot be cancelled on Razorpay', async () => {
    const { db } = fakeDb({ ...openSettings, ...awaitingOrder })
    const { db: svc, log } = fakeDb({ online_payments: { data: [openRow({ amount_inr: 4000 })] } })
    const { f, calls } = scriptedFetch([{ throws: true }])
    expect(await startOnlinePaymentCore(base(db, svc, f))).toEqual({ error: expect.stringContaining('Try again') })
    expect(calls).toHaveLength(1)
    expect(log.some((l) => l.op === 'insert' || l.op === 'update')).toBe(false)
  })
  it('says try again on a database fault while recording the link, and does not hand out another link', async () => {
    const { db } = fakeDb({ ...openSettings, ...awaitingOrder })
    let reads = 0
    const { db: svc } = fakeDb({
      online_payments: (op) => op === 'insert'
        ? { error: { message: 'timeout', code: '57014' } }
        : reads++ === 0 ? { data: [] } : { data: { link_url: 'https://rzp.io/i/other' } },
    })
    expect(await startOnlinePaymentCore(base(db, svc))).toEqual({ error: expect.stringContaining('Try again') })
  })
})

describe('the webhook, 25 Dec checks', () => {
  it('answers 500 when a closed link cannot be recorded, so Razorpay sends it again', async () => {
    const body = JSON.stringify({ event: 'payment_link.cancelled', payload: { payment_link: { entity: { id: 'plink_2' } } } })
    const { db } = fakeDb({})
    ;(db as unknown as { rpc: unknown }).rpc = async () => ({ data: null, error: { message: 'fetch failed' } })
    expect(await handleWebhookCore({ svc: () => db, cfg: CFG, rawBody: body, signature: sign(body) })).toBe(500)
  })
})

describe('an admin cancelling an order with online payments', () => {
  const later = '2026-12-25T00:00:00Z'
  const earlier = '2026-12-24T09:00:00Z'
  it('may cancel when the order has no online payment rows, or only closed or run-out links, and asks Razorpay nothing', async () => {
    for (const data of [[], [{ id: 'p1', link_id: 'plink_1', status: 'expired', expires_at: later }], [{ id: 'p1', link_id: 'plink_1', status: 'created', expires_at: earlier }]]) {
      const { db: svc } = fakeDb({ online_payments: { data } })
      const { f, calls } = scriptedFetch([{ json: {} }])
      expect(await closeLinksBeforeCancel({ svc, cfg: CFG, orderId: OID, fetchImpl: f, now: NOW })).toBeNull()
      expect(calls).toHaveLength(0)
    }
  })
  it('cancels an open link on Razorpay and marks it cancelled before the order is cancelled', async () => {
    const { db: svc, log } = fakeDb({ online_payments: { data: [{ id: 'p1', link_id: 'plink_1', status: 'created', expires_at: later }] } })
    const { f, calls } = scriptedFetch([{ json: {} }])
    expect(await closeLinksBeforeCancel({ svc, cfg: CFG, orderId: OID, fetchImpl: f, now: NOW })).toBeNull()
    expect(calls[0].url).toBe('https://api.razorpay.com/v1/payment_links/plink_1/cancel')
    expect(log.find((l) => l.op === 'update')?.args[0]).toEqual({ status: 'cancelled' })
  })
  it('refuses when a payment arrived, the link was just paid, cannot be closed, or online payments are off', async () => {
    for (const status of ['paid', 'amount_mismatch', 'duplicate']) {
      const { db: svc } = fakeDb({ online_payments: { data: [{ id: 'p1', link_id: 'plink_1', status, expires_at: later }] } })
      expect(await closeLinksBeforeCancel({ svc, cfg: CFG, orderId: OID, fetchImpl: scriptedFetch([{ json: {} }]).f, now: NOW })).toContain('online payment')
    }
    const open = [{ id: 'p1', link_id: 'plink_1', status: 'created', expires_at: later }]
    const paidNow = scriptedFetch([{ ok: false, status: 400 }, { json: { status: 'paid' } }])
    expect(await closeLinksBeforeCancel({ svc: fakeDb({ online_payments: { data: open } }).db, cfg: CFG, orderId: OID, fetchImpl: paidNow.f, now: NOW })).toContain('just been paid')
    expect(await closeLinksBeforeCancel({ svc: fakeDb({ online_payments: { data: open } }).db, cfg: CFG, orderId: OID, fetchImpl: scriptedFetch([{ throws: true }]).f, now: NOW })).toContain('Try again')
    expect(await closeLinksBeforeCancel({ svc: fakeDb({ online_payments: { data: open } }).db, cfg: null, orderId: OID, now: NOW })).toContain('runs out')
    expect(await closeLinksBeforeCancel({ svc: fakeDb({ online_payments: { error: { message: 'x' } } }).db, cfg: CFG, orderId: OID, now: NOW })).toContain('Could not cancel')
  })
})
