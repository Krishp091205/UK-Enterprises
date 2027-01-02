import { beforeEach, describe, expect, it, vi } from 'vitest'

// Added 21 Dec after the break-and-recheck: dropping the sign-in try limit, the 8-character password rule or the
// buyer/seller role list in sign-up went unnoticed, and so did removing the application honeypot.
const auth = { signUp: vi.fn(), signInWithPassword: vi.fn(), signOut: vi.fn() }
let allowed = true
vi.mock('next/navigation', () => ({ redirect: (to: string) => { throw new Error(`redirect ${to}`) } }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth }) }))
vi.mock('@/lib/accounts/auth', async (orig) => ({ ...(await orig<typeof import('@/lib/accounts/auth')>()), getProfile: async () => null, loadProfile: async () => ({ profile: null, failed: false }) }))
vi.mock('@/lib/security/loginLimit', () => ({ loginAllowed: async () => allowed, signupAllowed: async () => allowed, applyAllowed: async () => allowed }))
const submitCore = vi.fn(async () => ({ ok: true }))
vi.mock('@/lib/accounts/collectors', async (orig) => ({ ...(await orig<typeof import('@/lib/accounts/collectors')>()), submitApplicationCore: submitCore }))
const { signIn, signInDemo, signUp } = await import('@/app/auth/actions')
const { submitApplication } = await import('@/app/apply/actions')

const form = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f }

beforeEach(() => {
  Object.values(auth).forEach((f) => f.mockReset()); submitCore.mockClear(); allowed = true
  auth.signUp.mockResolvedValue({ data: { session: {} }, error: null })
})

describe('sign-in and sign-up limits', () => {
  it('too many tries stops the sign-in before the password is checked', async () => {
    allowed = false
    await expect(signIn(form({ email: 'a@x.co', password: 'whatever1' }))).rejects.toThrow('redirect /login?error=too_many')
    expect(auth.signInWithPassword).not.toHaveBeenCalled()
  })
  it('a password under 8 characters is refused before any account is made', async () => {
    await expect(signUp(form({ email: 'a@x.co', password: '1234567', full_name: 'A' }))).rejects.toThrow('error=password_length')
    expect(auth.signUp).not.toHaveBeenCalled()
  })
  it('sign-up only ever asks for a buyer or seller account, whatever the form says', async () => {
    for (const role of ['admin', 'collector', 'seller', '']) {
      await signUp(form({ email: 'a@x.co', password: 'longenough', full_name: 'A', role })).catch(() => {})
    }
    const roles = auth.signUp.mock.calls.map((c) => c[0].options.data.role)
    expect(roles).toEqual(['buyer', 'buyer', 'seller', 'buyer'])
  })
})

describe('seller application', () => {
  const good = { full_name: 'A', email: 'a@x.co', phone: '9999999999' }
  it('a filled hidden field (a bot) reports ok and stores nothing', async () => {
    expect(await submitApplication(form({ ...good, website: 'http://spam.test' }))).toEqual({ ok: true })
    expect(submitCore).not.toHaveBeenCalled()
  })
  it('a person filling the form is stored', async () => {
    expect(await submitApplication(form(good))).toEqual({ ok: true })
    expect(submitCore).toHaveBeenCalledTimes(1)
  })
})

// Added 29 Dec after the break-and-recheck.
describe('sign-up, demo and application checks, 29 Dec', () => {
  const good = { email: 'a@x.co', password: 'longenough', full_name: 'A' }
  it('a password over 72 characters or a business name over 200 is refused before any account is made', async () => {
    await expect(signUp(form({ ...good, password: 'x'.repeat(73) }))).rejects.toThrow('error=password_length')
    await expect(signUp(form({ ...good, business_name: 'x'.repeat(201) }))).rejects.toThrow('error=bad_business')
    expect(auth.signUp).not.toHaveBeenCalled()
  })
  it('too many sign-ups from one connection are stopped', async () => {
    allowed = false
    await expect(signUp(form(good))).rejects.toThrow('error=too_many')
    expect(auth.signUp).not.toHaveBeenCalled()
  })
  it('the demo accounts cannot be used while demo mode is off', async () => {
    vi.stubEnv('NEXT_PUBLIC_DEMO_MODE', 'false')
    await expect(signInDemo(form({ account: 'admin' }))).rejects.toThrow('error=demo_off')
    expect(auth.signInWithPassword).not.toHaveBeenCalled()
    vi.unstubAllEnvs()
  })
  it('too many applications from one connection are stopped', async () => {
    allowed = false
    expect(await submitApplication(form({ full_name: 'A', email: 'a@x.co', phone: '99' }))).toEqual({ error: expect.stringMatching(/Too many applications/) })
    expect(submitCore).not.toHaveBeenCalled()
  })
})
