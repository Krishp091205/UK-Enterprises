import { expect, test, type APIRequestContext } from '@playwright/test'
import { demoCookie } from './auth'

// No browser needed: follows each redirect by hand and fails on a loop.
const PAGES = ['/', '/catalogue', '/login', '/pending', '/buyer', '/seller', '/seller/new', '/admin', '/admin/users', '/admin/payments']
const HOME: Record<string, string> = { anon: '/login', admin: '/admin/payments', seller: '/seller', private: '/seller', buyer: '/catalogue', collector: '/catalogue' }

async function finalPath(request: APIRequestContext, path: string, cookie?: string) {
  const seen = [path]
  for (;;) {
    const r = await request.get(path, { headers: cookie ? { cookie } : {}, maxRedirects: 0 })
    let next: string | undefined = r.headers()["location"]
    // Streamed pages redirect inside the HTML instead of with a header.
    next ??= (await r.text()).match(/NEXT_REDIRECT;[a-z]*;([^;"\\]+);/)?.[1]
    if (!next) return { path, status: r.status(), seen }
    path = new URL(next, 'http://localhost').pathname
    expect(seen, `redirect loop: ${[...seen, path].join(' > ')}`).not.toContain(path)
    seen.push(path)
  }
}

for (const who of Object.keys(HOME)) {
  test(`${who}: every page settles without a redirect loop`, async ({ request }) => {
    const cookie = who === 'anon' ? undefined : await demoCookie(who)
    for (const p of PAGES) {
      const end = await finalPath(request, p, cookie)
      expect(end.status, end.seen.join(' > ')).toBe(200)
      expect(end.seen.length, end.seen.join(' > ')).toBeLessThanOrEqual(3)
      if (end.path !== p) expect(end.path, end.seen.join(' > ')).toBe(HOME[who])
    }
  })
}
