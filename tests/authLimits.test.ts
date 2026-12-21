import { beforeEach, describe, expect, it, vi } from 'vitest'

// Added 21 Dec after the break-and-recheck: dropping the sign-in try limit, the 8-character password rule or the
// buyer/seller role list in sign-up went unnoticed, and so did removing the application honeypot.
const auth = { signUp: vi.fn(), signInWithPassword: vi.fn(), signOut: vi.fn() }
let allowed = true
vi.mock('next/navigation', () => ({ redirect: (to: string) => { throw new Error(`redirect ${to}`) } }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth }) }))
vi.mock('@/lib/auth', async (orig) => ({ ...(await orig<typeof import('@/lib/auth')>()), getProfile: async () => null }))
vi.mock('@/lib/loginLimit', () => ({ loginAllowed: async () => allowed, signupAllowed: async () => allowed, applyAllowed: async () => allowed }))
const submitCore = vi.fn(async () => ({ ok: true }))
vi.mock('@/lib/collectors', async (orig) => ({ ...(await orig<typeof import('@/lib/collectors')>()), submitApplicationCore: submitCore }))
const { signIn, signUp } = await import('@/app/auth/actions')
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
