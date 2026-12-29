import { describe, expect, it, vi } from 'vitest'

// Added 29 Dec after the break-and-recheck: photo links must be short-lived.
vi.mock('server-only', () => ({}))
const sign = vi.fn<(paths: string[], seconds: number) => Promise<object>>(async (paths) => ({ data: paths.map((path) => ({ path, signedUrl: `https://f/${path}` })) }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ storage: { from: () => ({ createSignedUrls: sign }) } }) }))
const { signPhotos } = await import('@/lib/stones/stoneData')

describe('photo links', () => {
  it('stop working within 10 minutes', async () => {
    expect((await signPhotos(['s/a.jpg'])).get('s/a.jpg')).toBe('https://f/s/a.jpg')
    expect(sign.mock.calls[0][1]).toBeLessThanOrEqual(600)
  })
})
