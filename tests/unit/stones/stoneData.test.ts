import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
// Same error supabase-js throws when the service key setting is missing.
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => { throw new Error('supabaseKey is required.') } }))

const { certificateOf, signCertificate, signPhotos } = await import('@/lib/stones/stoneData')

describe('signing when the service key is missing', () => {
  it('shows the page without photos or certificate instead of failing', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect((await signPhotos(['a/1.jpg'])).size).toBe(0)
    expect(await signCertificate('a/c.pdf', 60)).toBeNull()
    expect(await certificateOf('00000000-0000-0000-0000-000000000000')).toBeNull()
  })
})
