import { beforeEach, describe, expect, it, vi } from 'vitest'

// Added 21 Dec after the break-and-recheck: dropping the id check, the uploads check or the "pending or rejected
// only" filter in the seller actions went unnoticed. Also covers the new certificate PDF check.
const calls: [string, unknown[]][] = []
let exists = true
let fileHead = '%PDF-1.7'
let deleted: unknown[] = [{ photos: [], certificate_path: null }]
const chain = (result: unknown) => {
  const q: Record<string, unknown> = {}
  for (const m of ['select', 'eq', 'in', 'update', 'delete']) q[m] = (...a: unknown[]) => { calls.push([m, a]); return q }
  q.insert = async (...a: unknown[]) => { calls.push(['insert', a]); return { error: null } }
  q.maybeSingle = async () => ({ data: { photos: [], certificate_path: null } })
  q.then = (ok: (v: unknown) => unknown) => ok(result)
  return q
}
const db = {
  from: () => chain({ data: deleted, error: null }),
  storage: {
    from: () => ({
      exists: async () => ({ data: exists }),
      remove: async () => ({}),
      createSignedUrl: async () => ({ data: { signedUrl: 'https://storage.test/c.pdf' } }),
    }),
  },
}
vi.mock('next/cache', () => ({ revalidatePath: () => {} }))
vi.mock('@/lib/accounts/auth', () => ({ requireRole: async () => ({ id: 'u1', role: 'seller', status: 'approved' }) }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => db }))
vi.stubGlobal('fetch', async () => new Response(fileHead))
const { createStone, updateStone, removeStone } = await import('@/app/seller/actions')

const ID = '11111111-1111-4111-8111-111111111111'
const form = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f }
const stone = { title: 'Ruby', category: 'gem', nature: 'natural', carat: '1', clarity: 'VS1', photos: 'u1/a.jpg' }
const certified = { ...stone, certificate_path: 'u1/c.pdf', cert_lab: 'GIA', cert_number: 'G1' }

beforeEach(() => { calls.length = 0; exists = true; fileHead = '%PDF-1.7'; deleted = [{ photos: [], certificate_path: null }] })

describe('seller actions', () => {
  it('a new stone whose upload is missing is not saved', async () => {
    exists = false
    expect(await createStone(form(stone))).toHaveProperty('error')
    expect(calls.some(([m]) => m === 'insert')).toBe(false)
  })
  it('a certificate that is not really a PDF is not saved', async () => {
    fileHead = '<html>'
    expect(await createStone(form(certified))).toEqual({ error: expect.stringMatching(/not a PDF/) })
    expect(calls.some(([m]) => m === 'insert')).toBe(false)
    fileHead = '%PDF-1.4'
    expect(await createStone(form(certified))).toEqual({ ok: true })
  })
  it('edit and remove refuse an id that is not a uuid before asking the database', async () => {
    for (const bad of ['1', 'x'.repeat(36), "1' or 1=1"]) {
      expect(await updateStone(bad, form(stone))).toEqual({ error: 'Invalid request.' })
      expect(await removeStone(bad)).toEqual({ error: 'Invalid request.' })
    }
    expect(calls).toHaveLength(0)
  })
  it('remove asks only for listings waiting for a check or rejected', async () => {
    expect(await removeStone(ID)).toEqual({ ok: true })
    expect(calls).toContainEqual(['in', ['status', ['pending_check', 'rejected']]])
  })
})
