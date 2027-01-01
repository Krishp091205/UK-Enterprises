import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
// Same error supabase-js throws when the service key setting is missing.
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => { throw new Error('supabaseKey is required.') } }))

const { certificateOf, isOwnerFolderPath, signCertificate, signPhotos } = await import('@/lib/stones/stoneData')

const OWNED = '11111111-1111-1111-1111-111111111111/1.jpg'
const CERT = '11111111-1111-1111-1111-111111111111/c.pdf'

describe('signing when the service key is missing', () => {
  it('shows the page without photos or certificate instead of failing', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect((await signPhotos([OWNED])).size).toBe(0)
    expect(await signCertificate(CERT, 60)).toBeNull()
    expect(await certificateOf('00000000-0000-0000-0000-000000000000')).toBeNull()
  })
})

describe('the service-role signers only ever touch own-folder paths', () => {
  it('accepts a <uuid>/<name> key, including a subfolder', () => {
    expect(isOwnerFolderPath(OWNED)).toBe(true)
    expect(isOwnerFolderPath('11111111-1111-1111-1111-111111111111/sub/photo.webp')).toBe(true)
  })
  it('rejects traversal, absolute, bare-bucket and non-uuid keys', () => {
    for (const bad of [
      '../22222222-2222-2222-2222-222222222222/1.jpg', // climb into another seller's folder
      '11111111-1111-1111-1111-111111111111/../x.jpg', // traversal inside the key
      '/etc/passwd', // absolute path
      'stone-photos/1.jpg', // bare bucket-relative key, no owner folder
      'not-a-uuid/1.jpg', // first segment is not a UUID
      '11111111-1111-1111-1111-111111111111', // folder only, no object
      '',
    ]) expect(isOwnerFolderPath(bad)).toBe(false)
    expect(isOwnerFolderPath(null)).toBe(false)
    expect(isOwnerFolderPath(undefined)).toBe(false)
  })
  it('refuses to sign a path outside an own folder, so the service role is never asked for it', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    // All filtered out before any service-role call; a valid path would instead reach the (mocked) failing client.
    expect((await signPhotos(['../x/1.jpg', '/etc/passwd', 'not-a-uuid/1.jpg'])).size).toBe(0)
    expect(await signCertificate('../x/c.pdf', 60)).toBeNull()
  })
})
