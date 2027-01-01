import { describe, expect, it, vi } from 'vitest'

// Added 29 Dec after the break-and-recheck: photo links must be short-lived.
vi.mock('server-only', () => ({}))
const sign = vi.fn<(paths: string[], seconds: number) => Promise<object>>(async (paths) => ({ data: paths.map((path) => ({ path, signedUrl: `https://f/${path}` })) }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ storage: { from: () => ({ createSignedUrls: sign }) } }) }))
const { signPhotos } = await import('@/lib/stones/stoneData')

describe('photo links', () => {
  it('stop working within 10 minutes', async () => {
    const p = '11111111-1111-1111-1111-111111111111/a.jpg'
    expect((await signPhotos([p])).get(p)).toBe(`https://f/${p}`)
    expect(sign.mock.calls[0][1]).toBeLessThanOrEqual(600)
  })
})
