import { beforeEach, describe, expect, it, vi } from 'vitest'

let user: { id: string } | null
let row: { data: unknown; error: { message: string } | null }
vi.mock('next/navigation', () => ({ redirect: (to: string) => { throw new Error(`redirect ${to}`) } }))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user } }), signOut: async () => ({}) },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => row }) }) }),
  }),
}))
const { default: PendingPage } = await import('@/app/pending/page')

const profile = (status: string, role = 'seller') => ({ id: 'u1', role, status, buyer_tier: null, seller_kind: 'open', full_name: 'A', business_name: null })

describe('pending page', () => {
  beforeEach(() => { user = { id: 'u1' }; row = { data: null, error: null } })
  it('shows the error page, not the login page, when the profile read fails while signed in', async () => {
    row = { data: null, error: { message: 'timed out' } }
    await expect(PendingPage()).rejects.toThrow('Could not load the account')
  })
  it('sends a signed-out visitor to login', async () => {
    user = null
    await expect(PendingPage()).rejects.toThrow('redirect /login')
  })
  it('says setup is incomplete when the profile row is really missing', async () => {
    await expect(PendingPage()).rejects.toThrow('redirect /login?error=setup_incomplete')
  })
  it('sends an approved account to its home, for example after an admin approves it in another tab', async () => {
    row = { data: profile('approved'), error: null }
    await expect(PendingPage()).rejects.toThrow('redirect /seller')
  })
  it('renders for pending and rejected accounts', async () => {
    for (const status of ['pending', 'rejected']) {
      row = { data: profile(status), error: null }
      expect(await PendingPage()).toBeTruthy()
    }
  })
})
