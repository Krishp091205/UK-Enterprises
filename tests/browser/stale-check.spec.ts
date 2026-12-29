import { expect, test } from '@playwright/test'
import { createClient } from '@supabase/supabase-js'
import { demoCookie } from './auth'

// Attack round, 29 Dec: the seller changes the listing while the admin has the stone checks page open.
test('Verify is refused when the listing changed after the admin opened the page', async ({ context, page }) => {
  const cookie = await demoCookie('admin')
  const cut = cookie.indexOf('=')
  await context.addCookies([{ name: cookie.slice(0, cut), value: cookie.slice(cut + 1), url: 'http://localhost:3000' }])
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
  const { data: seller } = await db.rpc('find_user_id_by_email', { p_email: 'seller@demo.uke' })
  const title = `Stale check ${Date.now()}`
  const { data: stone, error } = await db.from('stones')
    .insert({ seller_id: seller, title, category: 'gem', nature: 'natural', carat: 1, clarity: 'VS1', price_inr: 1000, created_at: '2020-01-01' })
    .select('id').single()
  expect(error).toBeNull()
  try {
    await page.goto('/admin/checks')
    const card = page.locator('li', { has: page.getByRole('heading', { name: title }) })
    await expect(card).toBeVisible()
    await db.from('stones').update({ price_inr: 999999 }).eq('id', stone!.id)
    await card.getByRole('button', { name: 'Verify' }).click()
    await expect(page.getByText('changed or already checked since you opened it')).toBeVisible()
    const { data } = await db.from('stones').select('status').eq('id', stone!.id).single()
    expect(data!.status).toBe('pending_check')
  } finally {
    await db.from('stones').delete().eq('id', stone!.id)
  }
})
