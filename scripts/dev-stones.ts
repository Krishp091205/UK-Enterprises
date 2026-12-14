// Dev-only: inserts a few sample stones into the local Supabase. Task 9's seed replaces this.
// Run: npx tsx scripts/dev-stones.ts
import { createClient } from '@supabase/supabase-js'
import { readFileSync } from 'node:fs'

const env: Record<string, string> = {}
for (const line of readFileSync('.env.local', 'utf8').split(/\r?\n/)) {
  const m = line.match(/^([A-Z0-9_]+)=(.*)$/)
  if (m) env[m[1]] = m[2].trim().replace(/^"|"$/g, '')
}
const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
})

async function seller(email: string, kind: 'open' | 'private') {
  const { data: list } = await sb.auth.admin.listUsers({ perPage: 1000 })
  let u = list.users.find((x) => x.email === email)
  if (!u) {
    const { data, error } = await sb.auth.admin.createUser({
      email, password: 'Dev-pass-123!', email_confirm: true, user_metadata: { role: 'seller' },
    })
    if (error) throw error
    u = data.user
  }
  const { error } = await sb.from('profiles').update({ status: 'approved', seller_kind: kind }).eq('id', u.id)
  if (error) throw error
  return u.id
}

async function main() {
  const open = await seller('dev-open-seller@test.local', 'open')
  const priv = await seller('dev-private-seller@test.local', 'private')
  await sb.from('stones').delete().like('title', '[dev] %')
  const base = { status: 'verified' }
  const rows = [
    { seller_id: open, title: '[dev] Burmese ruby', tier: 'open', category: 'gem', nature: 'natural', carat: 2.14, clarity: 'VS1', colour: 'Pigeon blood', cut: 'Oval', price_inr: 353600 },
    { seller_id: open, title: '[dev] Round brilliant diamond', tier: 'open', category: 'diamond', nature: 'natural', carat: 1.02, clarity: 'VVS2', colour: 'F', cut: 'Round', price_inr: 1250000 },
    { seller_id: open, title: '[dev] Lab-grown emerald', tier: 'open', category: 'gem', nature: 'lab_grown', carat: 3.5, clarity: 'SI1', colour: 'Green', cut: 'Emerald', price_inr: null },
    { seller_id: priv, title: '[dev] Collector sapphire', tier: 'collector', category: 'gem', nature: 'natural', carat: 8.7, clarity: 'IF', colour: 'Cornflower', cut: 'Cushion', price_inr: 4800000 },
    { seller_id: priv, title: '[dev] South Sea pearl', tier: 'open', category: 'pearl', nature: 'natural', carat: 12, clarity: null, colour: 'White', cut: null, price_inr: 96000, status: 'reserved' },
  ].map((r) => ({ ...base, ...r }))
  const { error } = await sb.from('stones').insert(rows)
  if (error) throw error
  console.log('inserted', rows.length)
}
main().catch((e) => { console.error(e); process.exit(1) })
