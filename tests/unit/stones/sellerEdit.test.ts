import { beforeEach, describe, expect, it, vi } from 'vitest'
import { memoryDb, type Row } from '../../support/memoryDb'

// Added 29 Dec after the break-and-recheck: editing a listing had only its id check covered.
let m: ReturnType<typeof memoryDb>
let head = '%PDF-1.7'
vi.mock('next/cache', () => ({ revalidatePath: () => {} }))
vi.mock('@/lib/accounts/auth', () => ({ requireRole: async () => ({ id: 'me', role: 'seller', status: 'approved' }) }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => m.db }))
vi.stubGlobal('fetch', async () => new Response(head))
const { createStone, removeStone, updateStone } = await import('@/app/seller/actions')

const ID = '11111111-1111-4111-8111-111111111111'
const FILES = ['stone-photos/me/a.jpg', 'stone-photos/me/b.jpg', 'certificates/me/c.pdf', 'certificates/me/new.pdf']
const row = (o: Row = {}): Row => ({ id: ID, seller_id: 'me', status: 'pending_check', title: 'Old', photos: ['me/a.jpg', 'me/b.jpg'], certificate_path: 'me/c.pdf', ...o })
const form = (o: Record<string, string> = {}) => {
  const f = new FormData()
  for (const [k, v] of Object.entries({ title: 'New', category: 'gem', nature: 'natural', carat: '1', clarity: 'VS1', photos: 'me/a.jpg', certificate_path: 'me/c.pdf', cert_lab: 'GIA', cert_number: 'G1', ...o })) f.set(k, v)
  return f
}
beforeEach(() => { head = '%PDF-1.7'; m = memoryDb({ stones: [row()] }, { files: FILES }) })

describe('editing a listing', () => {
  it('saves it and deletes only the files it no longer uses', async () => {
    expect(await updateStone(ID, form())).toEqual({ ok: true })
    expect(m.tables.stones[0].title).toBe('New')
    expect(m.removed).toEqual(['stone-photos/me/b.jpg'])
  })
  it('deletes the old certificate once a new one replaced it', async () => {
    expect(await updateStone(ID, form({ certificate_path: 'me/new.pdf' }))).toEqual({ ok: true })
    expect(m.removed).toContain('certificates/me/c.pdf')
  })
  it("refuses another seller's stone and one already on sale", async () => {
    for (const o of [{ seller_id: 'other' }, { status: 'verified' }, { status: 'sold' }]) {
      m = memoryDb({ stones: [row(o)] }, { files: FILES })
      expect(await updateStone(ID, form())).toHaveProperty('error')
      expect(m.tables.stones[0].title).toBe('Old')
      expect(m.removed).toEqual([])
    }
  })
  it('does not change a stone an admin verified while the seller was saving', async () => {
    vi.stubGlobal('fetch', async () => { m.tables.stones[0].status = 'verified'; return new Response(head) })
    expect(await updateStone(ID, form({ certificate_path: 'me/new.pdf' }))).toHaveProperty('error')
    expect(m.tables.stones[0].title).toBe('Old')
    expect(m.removed).toEqual([])
    vi.stubGlobal('fetch', async () => new Response(head))
  })
  it('refuses files that were never uploaded and a certificate that is not a PDF', async () => {
    expect(await updateStone(ID, form({ photos: 'me/ghost.jpg' }))).toEqual({ error: expect.stringMatching(/Upload not found/) })
    head = '<html>'
    expect(await updateStone(ID, form({ certificate_path: 'me/new.pdf' }))).toEqual({ error: expect.stringMatching(/not a PDF/) })
    expect(m.tables.stones[0].title).toBe('Old')
  })
  it('a failed save is reported and keeps every file', async () => {
    m = memoryDb({ stones: [row()] }, { files: FILES, errors: { 'stones.update': { message: 'down' } } })
    expect(await updateStone(ID, form())).toEqual({ error: expect.stringMatching(/could not be saved/) })
    expect(m.removed).toEqual([])
  })
})

describe('adding and removing a listing', () => {
  it('a failed save is reported, and the hourly limit is explained', async () => {
    const add = (message: string) => { m = memoryDb({}, { files: FILES, errors: { stones: { message } } }); return createStone(form()) }
    expect(await add('down')).toEqual({ error: expect.stringMatching(/could not be saved/) })
    expect(await add('listing rate limit reached')).toEqual({ error: expect.stringMatching(/40 listings/) })
  })
  it('removing takes the listing and its files, but reports a listing that cannot be removed', async () => {
    expect(await removeStone(ID)).toEqual({ ok: true })
    expect(m.tables.stones).toEqual([])
    expect(m.removed).toEqual(['stone-photos/me/a.jpg', 'stone-photos/me/b.jpg', 'certificates/me/c.pdf'])
    m = memoryDb({ stones: [row({ status: 'reserved' })] })
    expect(await removeStone(ID)).toHaveProperty('error')
    expect(m.tables.stones).toHaveLength(1)
  })
})
