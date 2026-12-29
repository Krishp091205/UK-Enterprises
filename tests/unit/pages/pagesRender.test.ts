import type { ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { memoryDb, type Row } from '../../support/memoryDb'

// Added 29 Dec after the break-and-recheck: the pages themselves were never drawn in the everyday tests, so one that
// showed another person's rows, the wrong money or a load error as "empty" went unnoticed. These draw the real pages
// from a small in-memory database. The database's own row rules are tested apart (tests/db).
let m: ReturnType<typeof memoryDb>
let me: Row
let online = false
vi.mock('server-only', () => ({}))
vi.mock('next/navigation', () => ({ notFound: () => { throw new Error('not found') }, redirect: (to: string) => { throw new Error(`redirect ${to}`) }, useRouter: () => ({}) }))
vi.mock('@/lib/accounts/auth', () => ({ requireRole: async () => me, getProfile: async () => me }))
vi.mock('@/lib/orders/reservations', async (orig) => ({ ...(await orig<typeof import('@/lib/orders/reservations')>()), releaseExpiredReservations: async () => {} }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => m.db }))
vi.mock('@/lib/payments/razorpay', async (orig) => ({ ...(await orig<typeof import('@/lib/payments/razorpay')>()), razorpayConfig: () => (online ? {} : null) }))
const signed: string[] = []
vi.mock('@/lib/stones/stoneData', async (orig) => ({
  ...(await orig<typeof import('@/lib/stones/stoneData')>()),
  signPhotos: async (ps: string[]) => { signed.push(...ps); return new Map(ps.filter((p) => !p.includes('gone')).map((p) => [p, `https://files.test/${p}`])) },
  signCertificate: async () => null, certificateOf: async () => null,
}))

const OID = '11111111-1111-4111-8111-111111111111'
type Page = (p: never) => Promise<ReactElement>
const draw = async (file: () => Promise<{ default: unknown }>, props: { params?: object; searchParams?: object } = {}) => {
  const page = (await file()).default as Page
  const html = renderToStaticMarkup(await page({ params: Promise.resolve(props.params ?? {}), searchParams: Promise.resolve(props.searchParams ?? {}) } as never))
  return html.replace(/<!-- -->/g, '')
}
const catalogue = (searchParams = {}) => draw(() => import('@/app/catalogue/page'), { searchParams })
const buyer = () => draw(() => import('@/app/buyer/page'))
const seller = () => draw(() => import('@/app/seller/page'))
const edit = () => draw(() => import('@/app/seller/[id]/edit/page'), { params: { id: OID } })
const pay = () => draw(() => import('@/app/pay/[orderId]/page'), { params: { orderId: OID } })
const payments = () => draw(() => import('@/app/admin/payments/page'))
const enquiries = () => draw(() => import('@/app/admin/enquiries/page'))
const checks = () => draw(() => import('@/app/admin/checks/page'))
const stonePage = () => draw(() => import('@/app/stone/[id]/page'), { params: { id: OID } })
const order = (html: string, ...names: string[]) => names.map((n) => html.indexOf(n))
const down = { message: 'connection lost' }

const stone = (o: Row): Row => ({ id: 'x', title: 'Ruby', tier: 'open', category: 'gem', nature: 'natural', carat: 1, clarity: 'VS1', price_inr: 1000, photos: [], status: 'verified', seller_label: 'Verified seller', has_certificate: false, cert_lab: null, created_at: '2026-12-01', ...o })
beforeEach(() => { me = { id: 'me', role: 'buyer', status: 'approved' }; online = false; signed.length = 0; m = memoryDb({}) })

describe('catalogue page', () => {
  it('lists stones on sale or reserved, never unchecked, rejected or sold ones', async () => {
    m = memoryDb({ listed_stones: ['verified', 'reserved', 'pending_check', 'rejected', 'sold'].map((status) => stone({ id: status, title: `T-${status}`, status })) })
    const html = await catalogue()
    expect(html).toContain('2 stones')
    for (const s of ['pending_check', 'rejected', 'sold']) expect(html).not.toContain(`T-${s}`)
    expect(html.match(/>Reserved</g)).toHaveLength(1)
  })
  it('sorts by price both ways, with "price on request" last', async () => {
    m = memoryDb({ listed_stones: [stone({ id: '1', title: 'Mid', price_inr: 500 }), stone({ id: '2', title: 'None', price_inr: null }), stone({ id: '3', title: 'Low', price_inr: 100 }), stone({ id: '4', title: 'High', price_inr: 900 })] })
    const up = order(await catalogue({ sort: 'price_asc' }), '>Low<', '>Mid<', '>High<', '>None<')
    expect(up).toEqual([...up].sort((a, b) => a - b))
    const falling = order(await catalogue({ sort: 'price_desc' }), '>High<', '>Mid<', '>Low<', '>None<')
    expect(falling).toEqual([...falling].sort((a, b) => a - b))
  })
  it('shows every stone exactly once across pages, also when all were added at the same time', async () => {
    const ids = Array.from({ length: 100 }, (_, i) => `s${String(i).padStart(3, '0')}`)
    const seen: string[] = []
    for (const page of ['1', '2', '3']) {
      // The database may return equal rows in any order each time, so shuffle them differently per page.
      const mixed = page === '2' ? [...ids].reverse() : ids
      m = memoryDb({ listed_stones: mixed.map((id) => stone({ id })) })
      seen.push(...[...(await catalogue({ page })).matchAll(/href="\/stone\/(s\d+)"/g)].map((x) => x[1]))
    }
    expect(seen).toHaveLength(100)
    expect(new Set(seen).size).toBe(100)
  })
  it('marks collector stones, and only those', async () => {
    for (const [tier, shown] of [['open', false], ['collector', true]] as const) {
      m = memoryDb({ listed_stones: [stone({ tier })] })
      expect((await catalogue()).includes('Collector Reserve')).toBe(shown)
    }
  })
  it('a load error says so and does not claim "0 stones"', async () => {
    m = memoryDb({}, { errors: { listed_stones: down } })
    const html = await catalogue()
    expect(html).toContain('could not be loaded')
    expect(html).not.toContain('0 stones')
    expect(html).not.toContain('No stones match')
  })
})

describe('stone page', () => {
  const at = (o: Row = {}) => { m = memoryDb({ listed_stones: [stone({ id: OID, ...o })] }) }
  it('offers Reserve to approved buyers only', async () => {
    at()
    expect(await stonePage()).toContain('>Reserve<')
    for (const p of [{ role: 'seller' }, { role: 'admin' }, { status: 'pending' }]) {
      me = { id: 'me', role: 'buyer', status: 'approved', ...p }
      expect(await stonePage()).not.toContain('>Reserve<')
    }
  })
})

describe('buyer dashboard', () => {
  it("shows the buyer's own enquiries, not another buyer's", async () => {
    const e = { stone_id: 'x', admin_reply: null, status: 'open', kind: 'enquiry', created_at: '2026-12-28T10:00:00Z' }
    m = memoryDb({ enquiries: [{ id: '1', buyer_id: 'me', message: 'mine', ...e }, { id: '2', buyer_id: 'other', message: 'theirs', ...e }], listed_stones: [stone({})] })
    const html = await buyer()
    expect(html).toContain('mine')
    expect(html).not.toContain('theirs')
  })
  it('a load error shows the error page, not empty lists', async () => {
    m = memoryDb({}, { errors: { buyer_orders: down } })
    await expect(buyer()).rejects.toEqual(down)
  })
})

describe('seller pages', () => {
  beforeEach(() => { me = { id: 'me', role: 'seller', status: 'approved' } })
  it("shows the seller's own stones and what they are paid after commission", async () => {
    m = memoryDb({
      stones: [stone({ id: '1', title: 'Mine', seller_id: 'me' }), stone({ id: '2', title: 'Theirs', seller_id: 'other' })],
      seller_orders: [{ id: 'o', stone_id: '1', amount_inr: 100_000, commission_inr: 5_000, status: 'paid' }],
    })
    const html = await seller()
    expect(html).toContain('Mine')
    expect(html).not.toContain('Theirs')
    expect(html).toContain('₹95,000')
  })
  it("does not open another seller's stone, or one on sale, for editing", async () => {
    for (const o of [{ seller_id: 'other', status: 'rejected' }, { seller_id: 'me', status: 'verified' }]) {
      m = memoryDb({ stones: [stone({ id: OID, ...o })] })
      await expect(edit()).rejects.toThrow('not found')
    }
    m = memoryDb({ stones: [stone({ id: OID, seller_id: 'me', status: 'rejected' })] })
    expect(await edit()).toContain('sends this stone back')
  })
})

describe('payment page', () => {
  const at = (settings: Row | null, onlineRow?: Row) => {
    m = memoryDb({ buyer_orders: [{ id: OID, stone_id: 'x', amount_inr: 5000, status: 'awaiting_payment', payment_ref: null }], payment_settings: settings ? [settings] : [], online_payments: onlineRow ? [{ order_id: OID, ...onlineRow }] : [] })
    return pay()
  }
  it('asks for direct payment unless a checkout is switched on', async () => {
    for (const s of [null, {}, { demo_checkout: false, online_checkout: false }]) expect(await at(s)).toContain('Pay UK Enterprises directly')
    expect(await at({ demo_checkout: true })).not.toContain('Pay UK Enterprises directly')
  })
  it('needs both the database switch and the server keys for online payment', async () => {
    expect(await at({ online_checkout: true })).toContain('Pay UK Enterprises directly')
    online = true
    expect(await at({ online_checkout: false })).toContain('Pay UK Enterprises directly')
    expect(await at({ online_checkout: true })).not.toContain('Pay UK Enterprises directly')
  })
  it('says "received" only for a full payment, not for one of the wrong amount', async () => {
    expect(await at(null, { status: 'paid', provider_payment_id: 'pay_1' })).toContain('Online payment received')
    expect(await at(null, { status: 'amount_mismatch', provider_payment_id: 'pay_1' })).not.toContain('Online payment received')
  })
})

describe('admin pages', () => {
  beforeEach(() => { me = { id: 'me', role: 'admin', status: 'approved' } })
  it('payments: shows the seller payout after commission and flags a second online payment', async () => {
    m = memoryDb({
      orders: [{ id: OID, amount_inr: 100_000, commission_inr: 5_000, status: 'paid', payment_ref: 'R1', stone: { title: 'Ruby', seller: { seller_kind: 'open' } }, buyer: null }],
      online_payments: [{ order_id: OID, status: 'paid', provider_payment_id: 'pay_1', paid_paise: 1 }, { order_id: OID, status: 'duplicate', provider_payment_id: 'pay_2', paid_paise: 10_000_000 }],
    }, { rpc: { payments_summary: { total_sales: 0, commission_earned: 0, pending_payments: 0, payouts_due: 0 } } })
    const html = await payments()
    expect(html).toContain('₹95,000')
    expect(html).toMatch(/Paid a second time online: pay_2, ₹1,00,000/)
  })
  it('enquiries: a reserved stone can be sold only to the buyer who holds it', async () => {
    const base = { stone_id: 'x', admin_reply: null, status: 'open', created_at: '2026-12-28T10:00:00Z', stone: { id: 'x', title: 'Ruby', price_inr: 1000, status: 'reserved' } }
    m = memoryDb({ enquiries: [{ id: '1', kind: 'reservation', message: 'hold', buyer: { full_name: 'Holder' }, ...base }, { id: '2', kind: 'enquiry', message: 'ask', buyer: { full_name: 'Other' }, ...base }] })
    const html = await enquiries()
    expect(html.match(/Create order/g)).toHaveLength(1)
    expect(html).toContain('This stone is reserved by Holder.')
  })
  it("stone checks: shows only photos from the seller's own folder", async () => {
    m = memoryDb({ stones: [stone({ id: '1', seller_id: 's1', status: 'pending_check', photos: ['s1/ok.jpg', 's2/theirs.jpg'] })] })
    await checks()
    expect(signed).toEqual(['s1/ok.jpg'])
  })
  it('stone checks: the admin sees every photo buyers would see, and is told when one cannot be opened', async () => {
    const photos = [1, 2, 3, 4, 5, 6].map((n) => `s1/${n}.jpg`)
    const row = (ps: string[]) => memoryDb({ stones: [stone({ id: '1', seller_id: 's1', status: 'pending_check', revision: 1, photos: ps })] })
    m = row(photos)
    const all = await checks()
    for (const p of photos) expect(all).toContain(`https://files.test/${p}`)
    expect(all).not.toContain('could not be opened')
    m = row(['s1/1.jpg', 's1/gone.jpg'])
    expect(await checks()).toContain('1 of 2 photos could not be opened')
  })
})
