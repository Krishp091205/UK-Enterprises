import { createHash } from 'node:crypto'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const rpc = vi.fn()
const hdrs = new Map<string, string>()
vi.mock('next/headers', () => ({ headers: async () => ({ get: (k: string) => hdrs.get(k) ?? null }) }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ rpc }) }))

const { loginAllowed, clearLoginTries, signupAllowed, applyAllowed, codeAllowed } = await import('@/lib/security/loginLimit')

beforeEach(() => { rpc.mockReset(); hdrs.clear(); vi.spyOn(console, 'error').mockImplementation(() => {}) })

describe('loginAllowed', () => {
  it('counts the visitor and the visitor plus email, never the raw address or email', async () => {
    hdrs.set('x-forwarded-for', '203.0.113.9, 10.0.0.1')
    rpc.mockResolvedValue({ data: true, error: null })
    expect(await loginAllowed('Buyer@Demo.uke')).toBe(true)
    const keys = rpc.mock.calls.map((c) => c[1].p_key as string)
    expect(rpc.mock.calls.map((c) => c[1].p_max)).toEqual([10, 30, 50])
    expect(keys.every((k) => /^[0-9a-f]{64}$/.test(k))).toBe(true)
    expect(new Set(keys).size).toBe(3)
  })
  it('refuses when any count is over', async () => {
    for (const over of [0, 1, 2]) {
      rpc.mockReset()
      for (let i = 0; i < 3; i++) rpc.mockResolvedValueOnce({ data: i !== over, error: null })
      expect(await loginAllowed('a@b.co')).toBe(false)
    }
  })
  it('lets the sign-in through when the count cannot be checked', async () => {
    rpc.mockRejectedValue(new Error('supabaseKey is required.'))
    expect(await loginAllowed('a@b.co')).toBe(true)
  })
})

describe('loginAllowed across addresses (attack check 21 Dec)', () => {
  it('counts one email from every address on one key, apart from login codes, max 50', async () => {
    rpc.mockResolvedValue({ data: true, error: null })
    const hash = (s: string) => createHash('sha256').update(s).digest('hex')
    for (const ip of ['203.0.113.9', '198.51.100.7']) { hdrs.set('x-forwarded-for', ip); await loginAllowed('Buyer@Demo.uke') }
    const third = rpc.mock.calls.filter((c) => c[1].p_max === 50).map((c) => c[1].p_key)
    expect(third).toEqual([hash('password|buyer@demo.uke'), hash('password|buyer@demo.uke')])
    expect(third[0]).not.toBe(hash('code|buyer@demo.uke'))
  })
})

describe('signupAllowed and applyAllowed', () => {
  it('count each address on its own key, apart from sign-in tries', async () => {
    hdrs.set('x-forwarded-for', '203.0.113.9')
    rpc.mockResolvedValue({ data: true, error: null })
    expect(await loginAllowed('a@b.co')).toBe(true)
    expect(await signupAllowed()).toBe(true)
    expect(await applyAllowed()).toBe(true)
    expect(rpc.mock.calls.map((c) => c[1].p_max)).toEqual([10, 30, 50, 10, 5])
    expect(new Set(rpc.mock.calls.map((c) => c[1].p_key)).size).toBe(5)
  })
  it('refuse once over the limit', async () => {
    rpc.mockResolvedValue({ data: false, error: null })
    expect(await signupAllowed()).toBe(false)
    expect(await applyAllowed()).toBe(false)
  })
  it('let the try through when the count cannot be checked', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'down' } })
    expect(await signupAllowed()).toBe(true)
  })
})

describe('clearLoginTries (day 4: reset on a correct password)', () => {
  it('clears the email and address-plus-email keys, never the bare address key', async () => {
    hdrs.set('x-forwarded-for', '203.0.113.9, 10.0.0.1')
    rpc.mockResolvedValue({ error: null })
    await clearLoginTries('Buyer@Demo.uke')
    const hash = (s: string) => createHash('sha256').update(s).digest('hex')
    expect(rpc.mock.calls).toHaveLength(1)
    expect(rpc.mock.calls[0][0]).toBe('clear_login_tries')
    expect(rpc.mock.calls[0][1].p_keys).toEqual([hash('203.0.113.9|buyer@demo.uke'), hash('password|buyer@demo.uke')])
    expect(rpc.mock.calls[0][1].p_keys).not.toContain(hash('203.0.113.9')) // the per-address total stays
  })
  it('does not throw when the count store cannot be reached', async () => {
    rpc.mockRejectedValue(new Error('supabaseKey is required.'))
    await expect(clearLoginTries('a@b.co')).resolves.toBeUndefined()
  })
})

describe('codeAllowed', () => {
  it('adds one count for the email across every address, max 20, same key from any address', async () => {
    rpc.mockResolvedValue({ data: true, error: null })
    hdrs.set('x-forwarded-for', '203.0.113.9')
    expect(await codeAllowed('Buyer@Demo.uke')).toBe(true)
    hdrs.set('x-forwarded-for', '198.51.100.7')
    expect(await codeAllowed('buyer@demo.uke')).toBe(true)
    const calls = rpc.mock.calls.map((c) => c[1] as { p_key: string; p_max: number })
    expect(calls.map((c) => c.p_max)).toEqual([10, 30, 20, 10, 30, 20])
    expect(calls[2].p_key).toBe(calls[5].p_key) // the email's own count ignores the address
    expect(calls[0].p_key).not.toBe(calls[3].p_key)
    expect(calls.every((c) => /^[0-9a-f]{64}$/.test(c.p_key))).toBe(true)
  })
  it('refuses once the email is over 20 from all addresses, even if this address is new', async () => {
    rpc.mockResolvedValueOnce({ data: true, error: null }).mockResolvedValueOnce({ data: true, error: null }).mockResolvedValueOnce({ data: false, error: null })
    expect(await codeAllowed('a@b.co')).toBe(false)
  })
  it('does not share the email count with password sign-in', async () => {
    rpc.mockResolvedValue({ data: true, error: null })
    await loginAllowed('a@b.co')
    await codeAllowed('a@b.co')
    const keys = rpc.mock.calls.map((c) => c[1].p_key as string)
    expect(new Set(keys).size).toBe(4) // shared: address and address|email; own: password|email and code|email
  })
})

// Added 19 Dec after the test-the-tests check: counting the last x-forwarded-for entry (the proxy) went unnoticed.
describe('visitor address', () => {
  it('counts the first x-forwarded-for entry, which Vercel sets to the visitor', async () => {
    hdrs.set('x-forwarded-for', '203.0.113.9, 10.0.0.1')
    rpc.mockResolvedValue({ data: true, error: null })
    await loginAllowed('a@b.co')
    const sha = (s: string) => createHash('sha256').update(s).digest('hex')
    expect(rpc.mock.calls.map((c) => c[1].p_key)).toEqual([sha('203.0.113.9|a@b.co'), sha('203.0.113.9'), sha('password|a@b.co')])
  })
})

