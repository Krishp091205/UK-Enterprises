import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { NextRequest } from 'next/server'
import { Pager } from '@/components/ui/Pager'
import { formatDateIST } from '@/lib/shared/format'
import { parseNewStone } from '@/lib/stones/sellerStone'
import { timedFetch } from '@/lib/supabase/timedFetch'

// Added 29 Dec after the break-and-recheck: single checks that could be taken out without any test noticing.
vi.mock('server-only', () => ({}))
type Options = { db?: object; global?: { fetch?: unknown }; cookies: { setAll: (l: object[], h?: object) => void } }
let made: Options | undefined
let refresh = false
vi.mock('@supabase/ssr', () => ({
  createServerClient: (_u: string, _k: string, o: Options) => {
    made = o
    return { auth: { getUser: async () => { if (refresh) o.cookies.setAll([{ name: 'sb', value: 'fresh', options: { path: '/', httpOnly: true } }]); return {} } } }
  },
}))
vi.mock('@supabase/supabase-js', () => ({ createClient: (_u: string, _k: string, o: Options) => { made = o; return {} } }))
vi.mock('next/headers', () => ({ cookies: async () => ({ getAll: () => [], set: () => {} }) }))
vi.mock('next/server', async (orig) => ({ ...(await orig<typeof import('next/server')>()), connection: async () => {} }))
afterEach(() => { made = undefined; refresh = false; vi.unstubAllGlobals() })

describe('database clients', () => {
  it('give up after 10 seconds and never retry, so a stalled database cannot hang a page', async () => {
    const server = await import('@/lib/supabase/server')
    const admin = await import('@/lib/supabase/admin')
    for (const make of [server.createClient, admin.createAdminClient]) {
      made = undefined
      await make()
      expect(made).toMatchObject({ db: { retry: false } })
      expect((made as unknown as Options).global?.fetch).toBe(timedFetch)
    }
  })
})

describe('staying signed in', () => {
  it('a refreshed session reaches the browser', async () => {
    refresh = true
    const { proxy } = await import('@/proxy')
    const res = await proxy(new NextRequest('https://site.test/buyer', { headers: { 'user-agent': 'Mozilla/5.0' } }))
    expect(res.cookies.get('sb')?.value).toBe('fresh')
  })
})

describe('page links', () => {
  const pager = (page: number, total: number) => renderToStaticMarkup(Pager({ page, size: 10, total, label: 'Pages', href: (n: number) => `/p${n}` }))
  it('Next is missing on the last page, Previous on the first', () => {
    expect(pager(1, 20)).toContain('Next')
    expect(pager(1, 20)).not.toContain('Previous')
    expect(pager(2, 20)).toContain('Previous')
    expect(pager(2, 20)).not.toContain('Next')
    expect(pager(1, 10)).toBe('')
  })
})

describe('seller form', () => {
  it('takes a title of 200 characters, not 201', () => {
    const parse = (title: string) => parseNewStone((k) => ({ title, category: 'pearl', nature: 'natural', carat: '1' } as Record<string, string>)[k] ?? null, () => [], 'u1')
    expect(parse('x'.repeat(200))).toHaveProperty('value')
    expect(parse('x'.repeat(201))).toEqual({ error: expect.stringMatching(/title/) })
  })
})

describe('missing dates', () => {
  it('a missing time never shows as 1 January 1970', async () => {
    const { heldUntil } = await import('@/lib/orders/reservations')
    for (const none of [null, undefined]) {
      expect(formatDateIST(none as never)).toBe('')
      expect(heldUntil(none as never)).toBe('24 hours from the request')
    }
  })
})
