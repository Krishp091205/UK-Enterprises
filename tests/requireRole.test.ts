import { beforeEach, describe, expect, it, vi } from 'vitest'

const signOut = vi.fn()
let user: { id: string } | null
let row: { data: unknown; error: { message: string } | null }
vi.mock('next/navigation', () => ({ redirect: (to: string) => { throw new Error(`redirect ${to}`) } }))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user } }), signOut },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => row }) }) }),
  }),
}))
const { requireRole } = await import('@/lib/auth')

describe('requireRole', () => {
  beforeEach(() => { signOut.mockClear(); user = { id: 'u1' }; row = { data: null, error: null } })
  it('keeps the person signed in when the profile read fails', async () => {
    row = { data: null, error: { message: 'timed out' } }
    await expect(requireRole('seller')).rejects.toThrow('Could not load the account')
    expect(signOut).not.toHaveBeenCalled()
  })
  it('signs out only this device when the profile row is really missing', async () => {
    await expect(requireRole('seller')).rejects.toThrow('redirect /login?error=setup_incomplete')
    expect(signOut).toHaveBeenCalledWith({ scope: 'local' })
  })
  it('sends a signed-out visitor to login', async () => {
    user = null
    await expect(requireRole('seller')).rejects.toThrow('redirect /login')
    expect(signOut).not.toHaveBeenCalled()
  })
  it('returns an approved profile with the right role', async () => {
    row = { data: { id: 'u1', role: 'seller', status: 'approved' }, error: null }
    await expect(requireRole('seller')).resolves.toMatchObject({ role: 'seller' })
  })
})
