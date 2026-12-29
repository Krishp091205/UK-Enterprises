import { afterEach, describe, expect, it, vi } from 'vitest'
import { approveApplicationCore, parseApplication, rejectApplicationCore, siteUrl, submitApplicationCore } from '@/lib/accounts/collectors'
import { memoryDb } from '../../support/memoryDb'

// Added 29 Dec after the break-and-recheck: collector approval had no test outside the ones that need a Supabase project.
type Setup = { status?: string; existing?: boolean; confirmed?: boolean; role?: string; errors?: Record<string, { message: string; code?: string }> }
function setup({ status = 'pending', existing = true, confirmed = true, role = 'buyer', errors }: Setup = {}) {
  const m = memoryDb({
    collector_applications: [{ id: 'a1', email: 'Asha@x.in', full_name: 'Asha', business_name: '', status }],
    profiles: [{ id: 'u1', role, buyer_tier: 'open', status: 'approved' }],
  }, { rpc: { find_user_id_by_email: existing ? 'u1' : null }, errors })
  const invited: string[] = []
  const admin = { ...(m.db as object), auth: { admin: {
    getUserById: async () => ({ data: { user: { email_confirmed_at: confirmed ? '2026-12-01' : null } }, error: null }),
    inviteUserByEmail: async (e: string) => { invited.push(e); return { data: { user: { id: 'u1' } }, error: null } },
  } } } as never
  return { admin, invited, app: () => m.tables.collector_applications[0], profile: () => m.tables.profiles[0] }
}

describe('approving a collector application', () => {
  it('upgrades an existing buyer without a second invite', async () => {
    const s = setup()
    expect(await approveApplicationCore(s.admin, 'a1')).toEqual({ ok: true })
    expect(s.profile()).toMatchObject({ buyer_tier: 'collector', status: 'approved' })
    expect(s.app().status).toBe('approved')
    expect(s.invited).toEqual([])
  })
  it('invites someone with no account', async () => {
    const s = setup({ existing: false })
    expect(await approveApplicationCore(s.admin, 'a1')).toEqual({ ok: true })
    expect(s.invited).toEqual(['asha@x.in'])
  })
  it('changes nothing for an application already decided, an unconfirmed email, or a seller or admin account', async () => {
    const cases: [Setup, string][] = [
      [{ status: 'rejected' }, 'Already processed'], [{ confirmed: false }, 'Existing account email is not confirmed'],
      [{ role: 'seller' }, 'This email belongs to a seller or admin account'], [{ role: 'admin' }, 'This email belongs to a seller or admin account'],
    ]
    for (const [o, error] of cases) {
      const s = setup(o)
      expect(await approveApplicationCore(s.admin, 'a1')).toEqual({ error })
      expect(s.profile().buyer_tier).toBe('open')
      expect(s.app().status).toBe(o.status ?? 'pending')
    }
  })
  it('never makes a seller a collector, even when the role check could not be read', async () => {
    const s = setup({ role: 'seller', errors: { 'profiles.select': { message: 'timed out' } } })
    expect(await approveApplicationCore(s.admin, 'a1')).toEqual({ error: 'Could not upgrade the account' })
    expect(s.profile().buyer_tier).toBe('open')
  })
  it('leaves the application waiting when the account could not be upgraded', async () => {
    const s = setup({ errors: { 'profiles.update': { message: 'timed out' } } })
    expect(await approveApplicationCore(s.admin, 'a1')).toEqual({ error: 'Could not upgrade the account' })
    expect(s.app().status).toBe('pending')
  })
  it('an application is decided once', async () => {
    const s = setup({ status: 'approved' })
    expect(await rejectApplicationCore(s.admin, 'a1')).toEqual({ error: 'Already processed' })
    expect(s.app().status).toBe('approved')
  })
})

describe('sending an application', () => {
  const good = { full_name: 'Asha', email: ' Asha@X.in ', phone: '98', business_name: '', city: '', note: '' }
  const parse = (o: Record<string, string>) => parseApplication((k) => ({ ...good, ...o })[k as keyof typeof good])
  it('tidies a good form and refuses a bad email or text that is too long', () => {
    expect(parse({})).toEqual({ value: { full_name: 'Asha', email: 'asha@x.in', phone: '98', business_name: '', city: '', note: null } })
    expect(parse({ email: 'asha' })).toEqual({ error: 'Enter a valid email address.' })
    expect(parse({ city: 'x'.repeat(201) })).toHaveProperty('error')
    expect(parse({ note: 'x'.repeat(1001) })).toHaveProperty('error')
  })
  it('never reveals that an email already applied, and explains the hourly limit', async () => {
    const send = (error: { message: string; code?: string }) => submitApplicationCore(memoryDb({}, { errors: { collector_applications: error } }).db, {} as never)
    expect(await send({ message: 'duplicate key', code: '23505' })).toEqual({ ok: true })
    expect(await send({ message: 'application rate limit reached' })).toEqual({ error: expect.stringMatching(/try again in an hour/) })
    expect(await send({ message: 'down' })).toEqual({ error: expect.stringMatching(/Could not submit/) })
  })
})

describe('siteUrl', () => {
  afterEach(() => vi.unstubAllEnvs())
  it('refuses to send people a localhost link from the live site', () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', '')
    vi.stubEnv('NODE_ENV', 'production')
    expect(() => siteUrl()).toThrow('NEXT_PUBLIC_SITE_URL')
  })
})
