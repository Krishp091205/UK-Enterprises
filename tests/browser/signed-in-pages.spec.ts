import { expect, test } from '@playwright/test'
import { demoCookie } from './auth'

// Attack round, 29 Dec: Admin -> Payments failed on every visit once saved stones existed in the database, and no
// test opened a signed-in page against a real one. Every signed-in page must load, not show the error page.
const PAGES = {
  admin: ['/admin/payments', '/admin/enquiries', '/admin/checks', '/admin/collectors', '/admin/users'],
  seller: ['/seller', '/seller/new'],
  buyer: ['/buyer', '/catalogue'],
  collector: ['/buyer', '/catalogue'],
}

for (const [account, paths] of Object.entries(PAGES)) {
  test(`every ${account} page loads`, async ({ context, page }) => {
    const cookie = await demoCookie(account)
    const cut = cookie.indexOf('=')
    await context.addCookies([{ name: cookie.slice(0, cut), value: cookie.slice(cut + 1), url: 'http://localhost:3000' }])
    for (const path of paths) {
      await page.goto(path)
      await expect(page).toHaveURL(new RegExp(`${path}$`))
      await expect(page.locator('main h1, section h1').first(), path).toBeVisible()
      await expect(page.getByText('Something went wrong'), path).toHaveCount(0)
    }
  })
}
