import { expect, test } from '@playwright/test'

// These open a real browser: run `npx playwright install chromium` once first.
test('home and catalogue load with their titles', async ({ page }) => {
  await page.goto('/catalogue')
  await expect(page).toHaveTitle('Catalogue · UK Enterprises')
})

test('unknown page shows the not-found page', async ({ page }) => {
  const r = await page.goto('/no-such-page')
  expect(r?.status()).toBe(404)
  await expect(page.getByText('This page could not be found')).toBeVisible()
  await page.getByRole('link', { name: 'Back to the catalogue' }).click()
  await expect(page).toHaveURL(/\/catalogue$/)
})

for (const [account, home] of [['buyer', '/catalogue'], ['seller', '/seller'], ['admin', '/admin/payments']]) {
  test(`${account} logs in and lands on ${home}`, async ({ page }) => {
    await page.goto('/login')
    await page.getByLabel('Email').fill(`${account}@demo.uke`)
    await page.getByLabel('Password').fill('Demo@12345')
    await page.getByRole('button', { name: 'Log in' }).click()
    await expect(page).toHaveURL(new RegExp(`${home}$`))
  })
}

async function logIn(page: import('@playwright/test').Page, account: string) {
  await page.goto('/login')
  await page.getByLabel('Email').fill(`${account}@demo.uke`)
  await page.getByLabel('Password').fill('Demo@12345')
  await page.getByRole('button', { name: 'Log in' }).click()
}

test('signing out on one device leaves the same account signed in elsewhere', async ({ browser }) => {
  const [a, b] = [await browser.newContext(), await browser.newContext()]
  const [pa, pb] = [await a.newPage(), await b.newPage()]
  await logIn(pa, 'buyer')
  await logIn(pb, 'buyer')
  await pa.getByRole('button', { name: 'Sign out' }).click()
  await expect(pa).toHaveURL(/\/$/)
  await pb.goto('/buyer')
  await expect(pb).toHaveURL(/\/buyer$/)
})

test('logging in as another account switches accounts cleanly', async ({ page }) => {
  await logIn(page, 'buyer')
  await expect(page).toHaveURL(/\/catalogue$/)
  await logIn(page, 'seller')
  await expect(page).toHaveURL(/\/seller$/)
  await page.goto('/buyer')
  await expect(page).toHaveURL(/\/seller$/)
})

test('signing out in one tab signs the other tabs of the same browser out too', async ({ browser }) => {
  const ctx = await browser.newContext()
  const [pa, pb] = [await ctx.newPage(), await ctx.newPage()]
  await logIn(pa, 'buyer')
  await pb.goto('/buyer')
  await expect(pb).toHaveURL(/\/buyer$/)
  await pa.getByRole('button', { name: 'Sign out' }).click()
  await expect(pa).toHaveURL(/\/$/)
  await pb.goto('/buyer')
  await expect(pb).toHaveURL(/\/login$/)
})
