import { expect, test } from '@playwright/test'
import { demoCookie, staleCookie } from './auth'

// No browser needed: bad links and odd input must give a page or a not-found, never the error page.
const Z = '00000000-0000-0000-0000-000000000000'
const BAD_IDS = ['abc', Z, '%27%3B--', 'x'.repeat(500), '..%2F..%2Fadmin', '%00']
const URLS = [
  ...BAD_IDS.flatMap((b) => [`/stone/${b}`, `/pay/${b}`, `/seller/${b}/edit`]),
  ...['abc', '-1', '0', '1.5', '99999999999999999999', '%00'].flatMap((p) =>
    ['/catalogue', '/admin/users', '/admin/enquiries', '/admin/payments'].map((u) => `${u}?page=${p}`)),
  '/catalogue?min_carat=abc&max_carat=-5&min_price=1e999&sort=drop',
  '/catalogue?clarity=' + 'Z'.repeat(2000),
  '/login?error=' + 'A'.repeat(5000),
  '/login?error=a&error=b',
  '/signup?error=%3Cscript%3Ealert(1)%3C%2Fscript%3E',
  '/set-password?code=bad',
]

for (const who of ['anon', 'buyer', 'seller', 'admin']) {
  test(`${who}: bad links and input never crash a page`, async ({ request }) => {
    const cookie = who === 'anon' ? undefined : await demoCookie(who)
    for (const url of URLS) {
      const r = await request.get(url, { headers: cookie ? { cookie } : {}, maxRedirects: 0 })
      const html = await r.text()
      expect(r.status(), url).toBeLessThan(500)
      expect(html, url).not.toContain('This page could not be loaded')
      expect(html, url).not.toContain('<script>alert(1)')
    }
  })
}

test('login and signup show only known messages, never text from the link', async ({ request }) => {
  const fake = 'Your account is locked, call 555'
  for (const page of ['/login', '/signup']) {
    expect(await (await request.get(`${page}?error=${encodeURIComponent(fake)}`)).text()).not.toContain(fake)
    expect(await (await request.get(`${page}?error=bad_email`)).text()).toContain('Enter a valid email address.')
  }
  expect(await (await request.get('/login?notice=check_email')).text()).toContain('Check your email to confirm your account')
  expect(await (await request.get('/login?error=confirm_first')).text()).toContain('Confirm your email first')
})

test('an expired session refreshes, and a broken cookie acts as signed out', async ({ request }) => {
  const stale = await request.get('/buyer', { headers: { cookie: staleCookie(await demoCookie('buyer')) }, maxRedirects: 0 })
  expect(await stale.text()).not.toContain('NEXT_REDIRECT')
  expect(stale.headers()['set-cookie']).toContain('-auth-token')
  const broken = await request.get('/buyer', { headers: { cookie: 'sb-127-auth-token=base64-bm9wZQ' }, maxRedirects: 0 })
  const html = await broken.text()
  expect(html).toMatch(/NEXT_REDIRECT;[a-z]*;\/login;/)
  expect(html).not.toContain('This page could not be loaded')
})

test('pages carry the script rules, and scanners are turned away', async ({ request }) => {
  const csp = (await request.get('/')).headers()['content-security-policy']
  expect(csp).toContain("script-src 'self'")
  expect(csp).toContain("frame-ancestors 'none'")
  expect(csp).not.toContain('unsafe-eval')
  expect((await request.get('/.env')).status()).toBe(404)
  expect((await request.get('/wp-login.php')).status()).toBe(404)
  expect((await request.get('/', { headers: { 'user-agent': 'sqlmap/1.8' } })).status()).toBe(403)
  expect((await request.get('/catalogue')).status()).toBe(200)
})
