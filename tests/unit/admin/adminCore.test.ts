import { describe, expect, it } from 'vitest'
import {
  approveSellerCore, createOrderCore, createPrivateSupplierCore, markPayoutCore, rejectStoneCore,
  releaseReservationCore, replyEnquiryCore, verifyStoneCore,
} from '@/lib/admin/admin'
import { memoryDb } from '../../support/memoryDb'

// Added 29 Dec after the break-and-recheck: these admin steps were only covered by the database tests, which need a
// Supabase project, so breaking them went unnoticed in the everyday test run.

describe('approving a seller', () => {
  const people = () => memoryDb({ profiles: [
    { id: 's1', role: 'seller', status: 'pending' }, { id: 's2', role: 'seller', status: 'rejected' }, { id: 'b1', role: 'buyer', status: 'pending' },
  ] })
  it('approves or rejects a pending seller', async () => {
    const { db, tables } = people()
    expect(await approveSellerCore(db, 's1', false)).toEqual({ ok: true })
    expect(tables.profiles[0].status).toBe('rejected')
    const again = people()
    expect(await approveSellerCore(again.db, 's1')).toEqual({ ok: true })
    expect(again.tables.profiles[0].status).toBe('approved')
  })
  it('leaves buyers and sellers already decided alone', async () => {
    const { db, tables } = people()
    for (const id of ['s2', 'b1']) expect(await approveSellerCore(db, id)).toEqual({ error: 'This seller is not pending.' })
    expect(tables.profiles.map((p) => p.status)).toEqual(['pending', 'rejected', 'pending'])
  })
})

describe('checking a stone', () => {
  const stones = () => memoryDb({ stones: [{ id: 'a', status: 'pending_check', revision: 1 }, { id: 'b', status: 'sold', revision: 1 }] })
  it('does not verify a stone the seller changed after the admin opened it', async () => {
    const { db, tables } = stones()
    tables.stones[0].revision = 2
    expect(await verifyStoneCore(db, 'a', 'open', null, 1)).toHaveProperty('error')
    expect(tables.stones[0].status).toBe('pending_check')
  })
  it('verifies a waiting stone with its tier and note, and never a sold one', async () => {
    const { db, tables } = stones()
    expect(await verifyStoneCore(db, 'a', 'collector', ' fine ', 1)).toEqual({ ok: true })
    expect(tables.stones[0]).toMatchObject({ status: 'verified', tier: 'collector', check_note: 'fine' })
    expect(await verifyStoneCore(db, 'b', 'open', null, 1)).toHaveProperty('error')
    expect(tables.stones[1].status).toBe('sold')
  })
  it('rejects only with a note, and the stone ends up rejected', async () => {
    const { db, tables } = stones()
    expect(await rejectStoneCore(db, 'a', '   ')).toEqual({ error: 'A note is required when rejecting a stone.' })
    expect(tables.stones[0].status).toBe('pending_check')
    expect(await rejectStoneCore(db, 'a', 'cloudy')).toEqual({ ok: true })
    expect(tables.stones[0]).toMatchObject({ status: 'rejected', check_note: 'cloudy' })
  })
})

describe('replying to an enquiry', () => {
  it('sends a reply to an open enquiry, never an empty one or one to a closed enquiry', async () => {
    const { db, tables } = memoryDb({ enquiries: [{ id: 'e1', status: 'open', admin_reply: null }, { id: 'e2', status: 'closed', admin_reply: null }] })
    expect(await replyEnquiryCore(db, 'e1', '  ')).toEqual({ error: 'Write a reply.' })
    expect(await replyEnquiryCore(db, 'e2', 'Hello')).toHaveProperty('error')
    expect(tables.enquiries.every((e) => e.admin_reply === null)).toBe(true)
    expect(await replyEnquiryCore(db, 'e1', ' Yes ')).toEqual({ ok: true })
    expect(tables.enquiries[0]).toMatchObject({ status: 'replied', admin_reply: 'Yes' })
  })
})

describe('orders', () => {
  it('a new order carries 5% commission', async () => {
    const { db, rpcCalls } = memoryDb({})
    expect(await createOrderCore(db, 'e1', 450_000)).toEqual({ ok: true })
    expect(rpcCalls).toEqual([['admin_create_order', { enquiry_id: 'e1', amount: 450_000, commission: 22_500 }]])
  })
  it('a refused payout or release is reported, with the reason', async () => {
    const refuse = (name: string, message: string) => memoryDb({}, { errors: { [`rpc.${name}`]: { message } } }).db
    expect(await markPayoutCore(refuse('admin_mark_payout', 'order not payable out'), 'o1')).toEqual({ error: 'Only paid orders can move to payout.' })
    expect(await markPayoutCore(refuse('admin_mark_payout', 'connection lost'), 'o1')).toEqual({ error: 'Could not update the order.' })
    expect(await releaseReservationCore(refuse('admin_release_reservation', 'unfinished order exists'), 's1')).toEqual({ error: 'This stone has an unfinished order and cannot be released.' })
  })
})

describe('inviting a private supplier', () => {
  const setup = (o: { existing?: string; errors?: Record<string, { message: string }>; role?: string } = {}) => {
    const m = memoryDb({ profiles: [{ id: 'new', role: o.role ?? 'seller', seller_kind: 'open', status: 'pending' }] }, { rpc: { find_user_id_by_email: o.existing ?? null }, errors: o.errors })
    const invited: string[] = []
    const svc = { ...(m.db as object), auth: { admin: { inviteUserByEmail: async (e: string) => { invited.push(e); return { data: { user: { id: 'new' } }, error: null } } } } } as never
    return { ...m, svc, invited }
  }
  it('invites the supplier as an approved private seller', async () => {
    const { svc, invited, tables } = setup()
    expect(await createPrivateSupplierCore(svc, ' Gems@Mine.in ', 'Mine', 'https://x/set-password')).toEqual({ ok: true })
    expect(invited).toEqual(['gems@mine.in'])
    expect(tables.profiles[0]).toMatchObject({ seller_kind: 'private', status: 'approved' })
  })
  it('sends no invite for a bad email or an email that already has an account', async () => {
    const bad = setup()
    expect(await createPrivateSupplierCore(bad.svc, 'not an email', 'Mine', 'x')).toEqual({ error: 'Enter a valid email address.' })
    const taken = setup({ existing: 'u9' })
    expect(await createPrivateSupplierCore(taken.svc, 'a@b.co', 'Mine', 'x')).toHaveProperty('error')
    expect([...bad.invited, ...taken.invited]).toEqual([])
  })
  it('says so when the invite went out but the profile could not be set up', async () => {
    const { svc } = setup({ role: 'buyer' })
    expect(await createPrivateSupplierCore(svc, 'a@b.co', 'Mine', 'x')).toEqual({ error: expect.stringMatching(/could not be set up/) })
  })
  it('a database fault while looking up the email is a message on the form, not a crash of the admin page', async () => {
    const { svc, invited } = setup({ errors: { 'rpc.find_user_id_by_email': { message: 'timed out' } } })
    expect(await createPrivateSupplierCore(svc, 'a@b.co', 'Mine', 'x')).toEqual({ error: 'Could not check this email. Try again in a moment.' })
    expect(invited).toEqual([])
  })
})
