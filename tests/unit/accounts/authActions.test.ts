import { beforeEach, describe, expect, it, vi } from 'vitest'

// Several accounts on one device: signing up, signing in and signing out must not leave the wrong person signed in.
const auth = { signUp: vi.fn(), signInWithPassword: vi.fn(), signOut: vi.fn() }
let profile: { role: string; status: string } | null = null
let profileFailed = false
vi.mock('next/navigation', () => ({ redirect: (to: string) => { throw new Error(`redirect ${to}`) } }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth }) }))
vi.mock('@/lib/accounts/auth', async (orig) => ({ ...(await orig<typeof import('@/lib/accounts/auth')>()), getProfile: async () => profile, loadProfile: async () => ({ profile, failed: profileFailed }) }))
vi.mock('@/lib/security/loginLimit', () => ({ loginAllowed: async () => true, clearLoginTries: async () => {}, signupAllowed: async () => true }))
const { signUp, signIn, signOut } = await import('@/app/auth/actions')

const form = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f }
const newUser = { email: 'b@x.co', password: 'longenough', full_name: 'B' }

beforeEach(() => { Object.values(auth).forEach((f) => f.mockReset()); profile = null; profileFailed = false })

describe('auth actions with more than one account', () => {
  it('signing up while another account is signed in, with email to confirm, signs that account out on this device only', async () => {
    auth.signUp.mockResolvedValue({ data: { session: null }, error: null })
    await expect(signUp(form(newUser))).rejects.toThrow('redirect /login?notice=check_email')
    expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' })
  })
  it('signing up with no confirmation step keeps the new session', async () => {
    auth.signUp.mockResolvedValue({ data: { session: {} }, error: null })
    await expect(signUp(form(newUser))).rejects.toThrow('redirect /catalogue')
    expect(auth.signOut).not.toHaveBeenCalled()
  })
  it('a failed sign-up signs no one out', async () => {
    auth.signUp.mockResolvedValue({ data: { session: null }, error: { code: 'user_already_exists' } })
    await expect(signUp(form(newUser))).rejects.toThrow('redirect /signup?error=user_exists')
    expect(auth.signOut).not.toHaveBeenCalled()
  })
  it('a wrong password while signed in as someone else leaves them signed in', async () => {
    auth.signInWithPassword.mockResolvedValue({ error: { code: 'invalid_credentials' } })
    await expect(signIn(form({ email: 'b@x.co', password: 'nope' }))).rejects.toThrow('redirect /login?error=bad_login')
    expect(auth.signOut).not.toHaveBeenCalled()
  })
  it('switching to a seller account lands on the seller page', async () => {
    auth.signInWithPassword.mockResolvedValue({ error: null })
    profile = { role: 'seller', status: 'approved' }
    await expect(signIn(form({ email: 's@x.co', password: 'longenough' }))).rejects.toThrow('redirect /seller')
  })
  it('signing in to an account with no profile signs out on this device and says setup is incomplete', async () => {
    auth.signInWithPassword.mockResolvedValue({ error: null })
    await expect(signIn(form({ email: 'n@x.co', password: 'longenough' }))).rejects.toThrow('redirect /login?error=setup_incomplete')
    expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' })
  })
  it('a fault reading the profile at sign-in shows the error page and signs no one out', async () => {
    auth.signInWithPassword.mockResolvedValue({ error: null })
    profileFailed = true
    await expect(signIn(form({ email: 'f@x.co', password: 'longenough' }))).rejects.toThrow('Could not load the account')
    expect(auth.signOut).not.toHaveBeenCalled()
  })
  it('a pending account lands on the pending page', async () => {
    auth.signInWithPassword.mockResolvedValue({ error: null })
    profile = { role: 'seller', status: 'pending' }
    await expect(signIn(form({ email: 'p@x.co', password: 'longenough' }))).rejects.toThrow('redirect /pending')
  })
  it('signing out ends this device only, never every session of the account', async () => {
    await expect(signOut()).rejects.toThrow('redirect /')
    expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' })
  })
})
