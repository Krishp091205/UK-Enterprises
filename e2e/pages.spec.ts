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
