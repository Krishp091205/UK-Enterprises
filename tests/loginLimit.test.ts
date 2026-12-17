import { beforeEach, describe, expect, it, vi } from 'vitest'

const rpc = vi.fn()
const hdrs = new Map<string, string>()
vi.mock('next/headers', () => ({ headers: async () => ({ get: (k: string) => hdrs.get(k) ?? null }) }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ rpc }) }))

const { loginAllowed, loginSucceeded, signupAllowed, applyAllowed } = await import('@/lib/loginLimit')

beforeEach(() => { rpc.mockReset(); hdrs.clear(); vi.spyOn(console, 'error').mockImplementation(() => {}) })

describe('loginAllowed', () => {
  it('counts the visitor and the visitor plus email, never the raw address or email', async () => {
    hdrs.set('x-forwarded-for', '203.0.113.9, 10.0.0.1')
    rpc.mockResolvedValue({ data: true, error: null })
    expect(await loginAllowed('Buyer@Demo.uke')).toBe(true)
    const keys = rpc.mock.calls.map((c) => c[1].p_key as string)
    expect(rpc.mock.calls.map((c) => c[1].p_max)).toEqual([10, 30])
    expect(keys.every((k) => /^[0-9a-f]{64}$/.test(k))).toBe(true)
    expect(new Set(keys).size).toBe(2)
  })
  it('refuses when either count is over', async () => {
    rpc.mockResolvedValueOnce({ data: true, error: null }).mockResolvedValueOnce({ data: false, error: null })
    expect(await loginAllowed('a@b.co')).toBe(false)
  })
  it('lets the sign-in through when the count cannot be checked', async () => {
    rpc.mockRejectedValue(new Error('supabaseKey is required.'))
    expect(await loginAllowed('a@b.co')).toBe(true)
  })
})

describe('signupAllowed and applyAllowed', () => {
  it('count each address on its own key, apart from sign-in tries', async () => {
    hdrs.set('x-forwarded-for', '203.0.113.9')
    rpc.mockResolvedValue({ data: true, error: null })
    expect(await loginAllowed('a@b.co')).toBe(true)
    expect(await signupAllowed()).toBe(true)
    expect(await applyAllowed()).toBe(true)
    expect(rpc.mock.calls.map((c) => c[1].p_max)).toEqual([10, 30, 10, 5])
    expect(new Set(rpc.mock.calls.map((c) => c[1].p_key)).size).toBe(4)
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

describe('loginSucceeded', () => {
  it('clears the account key and takes one try off the connection key, the same keys loginAllowed counts', async () => {
    hdrs.set('x-forwarded-for', '203.0.113.9')
    rpc.mockResolvedValue({ data: true, error: null })
    await loginAllowed('Buyer@Demo.uke')
    const [account, connection] = rpc.mock.calls.map((c) => c[1].p_key as string)
    rpc.mockReset()
    rpc.mockResolvedValue({ data: null, error: null })
    await loginSucceeded('buyer@demo.uke')
    expect(rpc.mock.calls.map((c) => [c[0], c[1]])).toEqual([
      ['login_succeeded', { p_key: account, p_clear: true }],
      ['login_succeeded', { p_key: connection, p_clear: false }],
    ])
  })
  it('never throws, so a counting fault cannot break a sign-in that worked', async () => {
    rpc.mockRejectedValue(new Error('down'))
    await expect(loginSucceeded('a@b.co')).resolves.toBeUndefined()
    rpc.mockResolvedValue({ data: null, error: { message: 'no such function' } })
    await expect(loginSucceeded('a@b.co')).resolves.toBeUndefined()
  })
})
