import { beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanCode, codeKind } from '@/lib/loginCode'

// Logging in with the code from an email.
const auth = { signInWithOtp: vi.fn(), verifyOtp: vi.fn() }
const jar = { set: vi.fn(), delete: vi.fn(), get: vi.fn() }
let profile: { role: string; status: string } | null = null
let allowed = true
vi.mock('next/navigation', () => ({ redirect: (to: string) => { throw new Error(`redirect ${to}`) } }))
vi.mock('next/headers', () => ({ cookies: async () => jar }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth }) }))
vi.mock('@/lib/auth', async (orig) => ({ ...(await orig<typeof import('@/lib/auth')>()), getProfile: async () => profile }))
vi.mock('@/lib/loginLimit', () => ({ loginAllowed: async () => allowed }))
const { requestCode, verifyCode } = await import('@/app/login/code/actions')

const form = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f }
beforeEach(() => { Object.values(auth).forEach((f) => f.mockReset()); Object.values(jar).forEach((f) => f.mockReset()); profile = null; allowed = true })

describe('code helpers', () => {
  it('accept only the known kinds, defaulting to a plain login code', () => {
    expect(codeKind('invite')).toBe('invite')
    expect(codeKind('recovery')).toBe('recovery')
    expect(codeKind('magiclink')).toBe('email')
    expect(codeKind(undefined)).toBe('email')
  })
  it('take digits only, allowing spaces and dashes from pasting', () => {
    expect(cleanCode(' 482 913 ')).toBe('482913')
    expect(cleanCode('482-913')).toBe('482913')
    expect(cleanCode('48291')).toBeNull()
    expect(cleanCode('abc123')).toBeNull()
  })
})

describe('asking for a code', () => {
  it('never creates an account and says the same whether or not the account exists', async () => {
    auth.signInWithOtp.mockResolvedValue({ error: { code: 'otp_disabled' } })
    await expect(requestCode(form({ email: 'Nobody@X.co' }))).rejects.toThrow('redirect /login/code?notice=code_sent')
    expect(auth.signInWithOtp).toHaveBeenCalledWith({ email: 'nobody@x.co', options: { shouldCreateUser: false } })
    auth.signInWithOtp.mockResolvedValue({ error: null })
    await expect(requestCode(form({ email: 'real@x.co' }))).rejects.toThrow('redirect /login/code?notice=code_sent')
  })
  it('remembers the address for the next step, only for the login pages', async () => {
    auth.signInWithOtp.mockResolvedValue({ error: null })
    await expect(requestCode(form({ email: 'real@x.co' }))).rejects.toThrow()
    expect(jar.set).toHaveBeenCalledWith('login_email', 'real@x.co', expect.objectContaining({ httpOnly: true, path: '/login' }))
  })
  it('stops when too many tries were made', async () => {
    allowed = false
    await expect(requestCode(form({ email: 'real@x.co' }))).rejects.toThrow('error=too_many')
    expect(auth.signInWithOtp).not.toHaveBeenCalled()
  })
})

describe('logging in with a code', () => {
  it('a plain code logs in and lands on the right home page', async () => {
    auth.verifyOtp.mockResolvedValue({ error: null })
    profile = { role: 'seller', status: 'approved' }
    await expect(verifyCode(form({ email: 's@x.co', code: '482 913' }))).rejects.toThrow('redirect /seller')
    expect(auth.verifyOtp).toHaveBeenCalledWith({ email: 's@x.co', token: '482913', type: 'email' })
  })
  it('an invite or reset code goes on to choose a password', async () => {
    auth.verifyOtp.mockResolvedValue({ error: null })
    await expect(verifyCode(form({ kind: 'invite', email: 'n@x.co', code: '111111' }))).rejects.toThrow('redirect /set-password')
    await expect(verifyCode(form({ kind: 'recovery', email: 'n@x.co', code: '111111' }))).rejects.toThrow('redirect /set-password')
  })
  it('a wrong code does not log in and keeps the kind', async () => {
    auth.verifyOtp.mockResolvedValue({ error: { code: 'otp_expired' } })
    await expect(verifyCode(form({ kind: 'invite', email: 'n@x.co', code: '000000' }))).rejects.toThrow('redirect /login/code?kind=invite&error=bad_code')
  })
  it('rubbish in the code box is refused before asking Supabase', async () => {
    await expect(verifyCode(form({ email: 'n@x.co', code: 'abc' }))).rejects.toThrow('error=bad_code')
    expect(auth.verifyOtp).not.toHaveBeenCalled()
  })
})
