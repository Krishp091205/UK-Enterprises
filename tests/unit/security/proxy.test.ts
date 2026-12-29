import { describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

// Added 21 Dec after the break-and-recheck: the proxy could ignore the bot block and no test noticed.
const getUser = vi.fn(async () => ({ data: { user: null } }))
vi.mock('@supabase/ssr', () => ({ createServerClient: () => ({ auth: { getUser } }) }))
const { proxy } = await import('@/proxy')
const req = (path: string, ua = 'Mozilla/5.0') => new NextRequest(`https://site.test${path}`, { headers: { 'user-agent': ua } })

describe('proxy', () => {
  it('turns away named attack tools and probe paths before any sign-in check', async () => {
    expect((await proxy(req('/', 'sqlmap/1.8'))).status).toBe(403)
    expect((await proxy(req('/.env'))).status).toBe(404)
    expect(getUser).not.toHaveBeenCalled()
  })
  it('lets people through and refreshes the session', async () => {
    expect((await proxy(req('/catalogue'))).status).toBe(200)
    expect(getUser).toHaveBeenCalledTimes(1)
  })
})
