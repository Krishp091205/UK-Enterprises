import { describe, it, expect } from 'vitest'
import { randomUUID } from 'node:crypto'
import { asUser, service } from './helpers'
import {
  approveApplicationCore, rejectApplicationCore, submitApplicationCore, parseApplication,
} from '../../src/lib/accounts/collectors'

const form = (o: Record<string, string>) => (k: string) => o[k]
const base = (email: string) => ({
  full_name: 'Test Collector', email, phone: '+91 99999 00000', business_name: 'Test Gems', city: 'Jaipur', note: null,
})

async function apply(email: string) {
  const { data, error } = await service().from('collector_applications').insert(base(email)).select('id').single()
  if (error) throw error
  return data.id as string
}
async function usersWith(email: string) {
  const { data } = await service().auth.admin.listUsers({ page: 1, perPage: 1000 })
  return data.users.filter((u) => u.email === email)
}

describe('collector applications', () => {
  it('rejects a missing email, phone, name, bad email and over-long note', () => {
    expect(parseApplication(form({ full_name: 'A', phone: '1' }))).toHaveProperty('error')
    expect(parseApplication(form({ full_name: 'A', email: 'nope', phone: '1' }))).toHaveProperty('error')
    expect(parseApplication(form({ full_name: 'A', email: 'a@b.co' }))).toHaveProperty('error')
    expect(parseApplication(form({ email: 'a@b.co', phone: '1' }))).toHaveProperty('error')
    expect(parseApplication(form({ full_name: 'A', email: 'a@b.co', phone: '1', note: 'x'.repeat(1001) }))).toHaveProperty('error')
    expect(parseApplication(form({ full_name: ' A ', email: ' A@B.co ', phone: '1' }))).toMatchObject({ value: { full_name: 'A', email: 'a@b.co' } })
  })

  it('anonymous visitors can submit but not read applications', async () => {
    const anon = await asUser('anon')
    const email = `anon-${randomUUID()}@test.local`
    expect(await submitApplicationCore(anon, base(email))).toEqual({ ok: true })
    const { data } = await anon.from('collector_applications').select('*')
    expect(data ?? []).toHaveLength(0)
  })

  it('approve creates the invited user as an approved collector, and a second approve is refused', async () => {
    const email = `new-${randomUUID()}@test.local`
    const id = await apply(email)
    expect(await approveApplicationCore(service(), id)).toEqual({ ok: true })
    const users = await usersWith(email)
    expect(users).toHaveLength(1)
    const { data: p } = await service().from('profiles').select('*').eq('id', users[0].id).single()
    expect(p).toMatchObject({ role: 'buyer', buyer_tier: 'collector', status: 'approved' })
    const { data: a } = await service().from('collector_applications').select('status').eq('id', id).single()
    expect(a!.status).toBe('approved')

    expect(await approveApplicationCore(service(), id)).toEqual({ error: 'Already processed' })
    expect(await usersWith(email)).toHaveLength(1)
  })

  it('existing account is upgraded in place with no new user', async () => {
    const buyer = await asUser('open_buyer')
    const { data: { user } } = await buyer.auth.getUser()
    const id = await apply(user!.email!)
    expect(await approveApplicationCore(service(), id)).toEqual({ ok: true })
    expect(await usersWith(user!.email!)).toHaveLength(1)
    const { data: p } = await service().from('profiles').select('*').eq('id', user!.id).single()
    expect(p).toMatchObject({ role: 'buyer', buyer_tier: 'collector', status: 'approved' })
  })

  it('a rejected buyer is not reinstated or upgraded through an application approval', async () => {
    const buyer = await asUser('open_buyer')
    const { data: { user } } = await buyer.auth.getUser()
    await service().from('profiles').update({ status: 'rejected' }).eq('id', user!.id)
    const id = await apply(user!.email!)
    expect(await approveApplicationCore(service(), id)).toEqual({ error: 'This account was rejected. Reinstate it under Users before approving.' })
    const { data: p } = await service().from('profiles').select('status,buyer_tier').eq('id', user!.id).single()
    expect(p).toMatchObject({ status: 'rejected', buyer_tier: 'open' })
    const { data: a } = await service().from('collector_applications').select('status').eq('id', id).single()
    expect(a!.status).toBe('pending')
  })

  it('email belonging to a seller leaves the application pending', async () => {
    const seller = await asUser('seller')
    const { data: { user } } = await seller.auth.getUser()
    const id = await apply(user!.email!)
    expect(await approveApplicationCore(service(), id)).toEqual({ error: 'This email belongs to a seller or admin account' })
    const { data: a } = await service().from('collector_applications').select('status').eq('id', id).single()
    expect(a!.status).toBe('pending')
    expect(await approveApplicationCore(service(), randomUUID())).toEqual({ error: 'Application not found' })
  })

  it('reject marks rejected and cannot be repeated or approved afterwards', async () => {
    const email = `rej-${randomUUID()}@test.local`
    const id = await apply(email)
    expect(await rejectApplicationCore(service(), id)).toEqual({ ok: true })
    expect(await rejectApplicationCore(service(), id)).toEqual({ error: 'Already processed' })
    expect(await approveApplicationCore(service(), id)).toEqual({ error: 'Already processed' })
    expect(await usersWith(email)).toHaveLength(0)
  })

  it('refuses to upgrade an existing account whose email is not confirmed', async () => {
    const email = `unconf-${randomUUID()}@test.local`
    const { error } = await service().auth.admin.createUser({ email, password: 'Test-pass-123!', email_confirm: false })
    expect(error).toBeNull()
    const id = await apply(email)
    expect(await approveApplicationCore(service(), id)).toEqual({ error: 'Existing account email is not confirmed' })
    const { data } = await service().from('collector_applications').select('status').eq('id', id).single()
    expect(data!.status).toBe('pending')
  })
})
