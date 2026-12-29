// Demo seed for the local Supabase. Idempotent: users are matched by email, stones/orders/
// enquiries/applications owned by the demo accounts are rebuilt on every run.
// Run: npx tsx scripts/seed.ts
import { createClient } from '@supabase/supabase-js'
import { readFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'
import { commission } from '../src/lib/shared/format'

const env: Record<string, string> = {}
for (const line of readFileSync('.env.local', 'utf8').split(/\r?\n/)) {
  const m = line.match(/^([A-Z0-9_]+)=(.*)$/)
  if (m) env[m[1]] = m[2].trim().replace(/^"|"$/g, '')
}
const host = new URL(env.NEXT_PUBLIC_SUPABASE_URL).hostname
if (!['127.0.0.1', 'localhost'].includes(host) && process.env.SEED_ALLOW_REMOTE !== 'true') {
  console.error('Refusing to seed a non-local Supabase. Set SEED_ALLOW_REMOTE=true to override (creates demo accounts with a public password).')
  process.exit(1)
}
const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
})
const PASSWORD = 'Demo@12345'

// ---------- placeholder images (PNG via zlib, no dependencies) ----------
const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
function crc32(buf: Buffer): number {
  let c = 0xffffffff
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body))
  return Buffer.concat([len, body, crc])
}
type RGB = [number, number, number]
function png(size: number, pixel: (x: number, y: number) => RGB): Buffer {
  const raw = Buffer.alloc(size * (size * 3 + 1))
  let o = 0
  for (let y = 0; y < size; y++) {
    raw[o++] = 0
    for (let x = 0; x < size; x++) {
      const p = pixel(x, y)
      for (let i = 0; i < 3; i++) raw[o++] = Math.max(0, Math.min(255, Math.round(p[i])))
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 2
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0)),
  ])
}
const BG: RGB = [14, 12, 9]
// Glowing gem on the dark showroom background; facets are suggested by angular banding.
function gemImage(core: RGB, rim: RGB, facets: number, phase = 0): Buffer {
  const S = 600, c = S / 2
  return png(S, (x, y) => {
    const dx = x - c, dy = y - c, d = Math.hypot(dx, dy) / (S * 0.34)
    if (d >= 1) {
      const glow = Math.max(0, 1 - (d - 1) * 1.6) * 0.35
      return [BG[0] + rim[0] * glow, BG[1] + rim[1] * glow, BG[2] + rim[2] * glow]
    }
    const band = 0.5 + 0.5 * Math.sin(Math.atan2(dy, dx) * facets + phase)
    const k = Math.pow(1 - d, 0.7) * 0.85 + band * 0.18
    const hl = Math.max(0, 1 - Math.hypot(dx + 70, dy + 90) / 90) * 140
    return [0, 1, 2].map((i) => rim[i] + (core[i] - rim[i]) * k + hl) as RGB
  })
}
function pearlImage(): Buffer {
  const S = 600, c = S / 2
  return png(S, (x, y) => {
    const dx = x - c, dy = y - c, r = Math.hypot(dx, dy) / (S * 0.3)
    if (r > 1) {
      const glow = Math.max(0, 1 - (r - 1) * 1.8) * 0.3
      return [BG[0] + 232 * glow, BG[1] + 222 * glow, BG[2] + 200 * glow]
    }
    const light = Math.max(0, 1 - Math.hypot((dx + 80) / (S * 0.3) - 0.1, (dy + 90) / (S * 0.3) - 0.1) / 1.6)
    const irid = 12 * Math.sin(r * 9 + dx / 40)
    return [175 + 70 * light + irid, 165 + 75 * light, 150 + 80 * light - irid]
  })
}
const IMAGES: Record<string, () => Buffer> = {
  diamond: () => gemImage([232, 244, 255], [110, 150, 205], 16),
  ruby: () => gemImage([240, 70, 85], [95, 8, 28], 12, 0.6),
  emerald: () => gemImage([70, 200, 130], [8, 70, 45], 8, 0.3),
  sapphire: () => gemImage([90, 130, 235], [15, 28, 105], 14, 1.1),
  pearl: pearlImage,
  zirconia: () => gemImage([245, 235, 250], [150, 110, 190], 10, 0.9),
}

// Minimal valid one-page PDF.
function certificatePdf(title: string): Buffer {
  const text = `BT /F1 22 Tf 72 700 Td (Lab Certificate - Demo) Tj 0 -34 Td /F1 13 Tf (${title.replace(/[()\\]/g, '')}) Tj 0 -24 Td (Specimen document for the UK Enterprises demo. Not a real certificate.) Tj ET`
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${text.length} >>\nstream\n${text}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]
  let out = '%PDF-1.4\n'
  const offs: number[] = []
  objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n` })
  const xref = out.length
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return Buffer.from(out, 'latin1')
}

// ---------- helpers ----------
async function ensureUser(email: string, role: 'buyer' | 'seller', profile: Record<string, unknown>) {
  const { data: list, error: le } = await sb.auth.admin.listUsers({ perPage: 1000 })
  if (le) throw le
  let u = list.users.find((x) => x.email === email)
  if (!u) {
    const { data, error } = await sb.auth.admin.createUser({
      email, password: PASSWORD, email_confirm: true, user_metadata: { role },
    })
    if (error) throw error
    u = data.user
  } else {
    await sb.auth.admin.updateUserById(u.id, { password: PASSWORD, email_confirm: true })
  }
  const { error } = await sb.from('profiles').update({ status: 'approved', ...profile }).eq('id', u.id)
  if (error) throw error
  return u.id
}

async function wipeFolder(bucket: string, folder: string) {
  const { data } = await sb.storage.from(bucket).list(folder, { limit: 1000 })
  const paths = (data ?? []).map((f) => `${folder}/${f.name}`)
  if (paths.length) await sb.storage.from(bucket).remove(paths)
}

async function upload(bucket: string, path: string, buf: Buffer, type: string) {
  const { error } = await sb.storage.from(bucket).upload(path, new Blob([new Uint8Array(buf)], { type }), { contentType: type, upsert: true })
  if (error) throw new Error(`upload ${bucket}/${path}: ${error.message}`)
}

async function must<T>(p: PromiseLike<{ data: T; error: { message: string } | null }>, what: string): Promise<T> {
  const { data, error } = await p
  if (error) throw new Error(`${what}: ${error.message}`)
  return data
}

// ---------- seed ----------
async function main() {
  await ensureUser('admin@demo.uke', 'buyer', { role: 'admin', buyer_tier: null, seller_kind: null, full_name: 'UKE Admin' })
  const buyer = await ensureUser('buyer@demo.uke', 'buyer', { buyer_tier: 'open', full_name: 'Aarav Mehta' })
  const collector = await ensureUser('collector@demo.uke', 'buyer', { buyer_tier: 'collector', full_name: 'Meera Kapoor', business_name: 'Kapoor Heritage Jewellers' })
  const open = await ensureUser('seller@demo.uke', 'seller', { seller_kind: 'open', full_name: 'Rohan Shah', business_name: 'Shah Gems' })
  const priv = await ensureUser('private@demo.uke', 'seller', { seller_kind: 'private', full_name: 'UK Enterprises', business_name: 'UK Enterprises Collection' })

  // Local demo only: buyers can use the demo checkout. A live database keeps it off.
  await must(sb.from('payment_settings').update({ demo_checkout: true }).eq('id', true).select('id'), 'demo checkout on')

  // Clean slate for everything the demo accounts own.
  const sellerIds = [open, priv]
  const old = await must(sb.from('stones').select('id').in('seller_id', sellerIds), 'list stones')
  const oldIds = (old ?? []).map((s) => s.id)
  if (oldIds.length) {
    await must(sb.from('orders').delete().in('stone_id', oldIds).select('id'), 'delete orders')
    await must(sb.from('stones').delete().in('id', oldIds).select('id'), 'delete stones')
  }
  for (const s of sellerIds) { await wipeFolder('stone-photos', s); await wipeFolder('certificates', s) }
  await must(sb.from('collector_applications').delete().in('email', ['ananya.rao@example.com', 'vikram.jain@example.com']).select('id'), 'delete applications')

  type Spec = {
    key: string; seller: string; title: string; tier: 'open' | 'collector'; category: 'diamond' | 'gem' | 'pearl' | 'artificial'
    nature: 'natural' | 'lab_grown' | 'artificial'; carat: number; clarity: string | null; colour: string | null; cut: string | null
    price: number | null; status: 'pending_check' | 'verified' | 'rejected' | 'reserved' | 'sold'; img: keyof typeof IMAGES; cert: boolean; note?: string
  }
  const stones: Spec[] = [
    { key: 'd1', seller: open, title: 'Round brilliant diamond, 1 ct', tier: 'open', category: 'diamond', nature: 'natural', carat: 1.0, clarity: 'VS1', colour: 'F', cut: 'Round brilliant', price: 353600, status: 'verified', img: 'diamond', cert: true },
    { key: 'd2', seller: open, title: 'Oval lab-grown diamond, 1 ct', tier: 'open', category: 'diamond', nature: 'lab_grown', carat: 1.0, clarity: 'VVS2', colour: 'E', cut: 'Oval', price: 47500, status: 'verified', img: 'diamond', cert: true },
    { key: 'd3', seller: priv, title: 'Emerald-cut diamond, D colour, internally flawless', tier: 'collector', category: 'diamond', nature: 'natural', carat: 2.51, clarity: 'IF', colour: 'D', cut: 'Emerald', price: 2150000, status: 'verified', img: 'diamond', cert: true },
    { key: 'g1', seller: priv, title: 'Pigeon-blood ruby', tier: 'collector', category: 'gem', nature: 'natural', carat: 3.2, clarity: 'VS1', colour: 'Pigeon blood red', cut: 'Oval', price: null, status: 'verified', img: 'ruby', cert: true },
    { key: 'g2', seller: open, title: 'Vivid green emerald', tier: 'open', category: 'gem', nature: 'natural', carat: 2.8, clarity: 'VS2', colour: 'Vivid green', cut: 'Cushion', price: 420000, status: 'reserved', img: 'emerald', cert: true },
    { key: 'g3', seller: priv, title: 'Cornflower-blue sapphire', tier: 'open', category: 'gem', nature: 'natural', carat: 5.1, clarity: 'VS1', colour: 'Cornflower blue', cut: 'Cushion', price: 310000, status: 'reserved', img: 'sapphire', cert: true },
    { key: 'g4', seller: open, title: 'Lab-grown ruby', tier: 'open', category: 'gem', nature: 'lab_grown', carat: 2.0, clarity: 'VS1', colour: 'Deep red', cut: 'Oval', price: 38000, status: 'reserved', img: 'ruby', cert: true },
    { key: 'p1', seller: priv, title: 'White round pearl', tier: 'open', category: 'pearl', nature: 'natural', carat: 9.5, clarity: null, colour: 'White, silver overtone', cut: null, price: 96000, status: 'verified', img: 'pearl', cert: false },
    { key: 'p2', seller: priv, title: 'Golden round pearl', tier: 'collector', category: 'pearl', nature: 'natural', carat: 12.4, clarity: null, colour: 'Golden', cut: null, price: 480000, status: 'reserved', img: 'pearl', cert: true },
    { key: 'a1', seller: open, title: 'Cubic zirconia, brilliant cut', tier: 'open', category: 'artificial', nature: 'artificial', carat: 3.0, clarity: null, colour: 'Colourless', cut: 'Round brilliant', price: 2500, status: 'pending_check', img: 'zirconia', cert: false },
    { key: 'd4', seller: open, title: 'Pear-shaped diamond', tier: 'open', category: 'diamond', nature: 'natural', carat: 0.75, clarity: 'VS1', colour: 'G', cut: 'Pear', price: 140000, status: 'rejected', img: 'diamond', cert: true, note: 'Certificate grade does not match the stone: clarity measured SI1, listed as VS1.' },
    { key: 'd5', seller: priv, title: 'Cushion diamond, 1.5 ct', tier: 'collector', category: 'diamond', nature: 'natural', carat: 1.5, clarity: 'VVS1', colour: 'E', cut: 'Cushion', price: 780000, status: 'sold', img: 'diamond', cert: true },
  ]

  const ids: Record<string, string> = {}
  for (const [i, s] of stones.entries()) {
    const id = crypto.randomUUID()
    ids[s.key] = id
    const photo = `${s.seller}/${id}-1.png`
    await upload('stone-photos', photo, IMAGES[s.img](), 'image/png')
    let certificate_path: string | null = null
    if (s.cert) {
      certificate_path = `${s.seller}/${id}-cert.pdf`
      await upload('certificates', certificate_path, certificatePdf(s.title), 'application/pdf')
    }
    await must(sb.from('stones').insert({
      id, seller_id: s.seller, title: s.title, tier: s.tier, category: s.category, nature: s.nature,
      carat: s.carat, clarity: s.clarity, colour: s.colour, cut: s.cut, price_inr: s.price,
      photos: [photo], certificate_path, status: s.status, check_note: s.note ?? null,
      created_at: new Date(Date.now() - (stones.length - i) * 86400000).toISOString(),
    }).select('id'), `insert stone ${s.key}`)
  }

  // Enquiries
  const ago = (days: number) => new Date(Date.now() - days * 86400000).toISOString()
  await must(sb.from('enquiries').insert([
    { stone_id: ids.d3, buyer_id: collector, kind: 'enquiry', message: 'Could you share the full grading report and a magnified video?', status: 'open', created_at: ago(1) },
    { stone_id: ids.d1, buyer_id: buyer, kind: 'enquiry', message: 'Is the price negotiable for two matching stones?', admin_reply: 'We can arrange a second 1 ct stone of similar grade. Reserve this one and we will confirm the pair.', status: 'replied', created_at: ago(3) },
    { stone_id: ids.g3, buyer_id: buyer, message: 'Reservation request', kind: 'reservation', status: 'open', created_at: ago(2) },
    { stone_id: ids.g2, buyer_id: buyer, message: 'Reservation request', kind: 'reservation', status: 'closed', created_at: ago(6) },
    { stone_id: ids.g4, buyer_id: buyer, message: 'Reservation request', kind: 'reservation', status: 'closed', created_at: ago(9) },
    { stone_id: ids.p2, buyer_id: collector, message: 'Reservation request', kind: 'reservation', status: 'closed', created_at: ago(12) },
    { stone_id: ids.d5, buyer_id: collector, message: 'Reservation request', kind: 'reservation', status: 'closed', created_at: ago(20) },
  ]).select('id'), 'insert enquiries')

  // One order per payment status. Reserved stones above match their orders; the sold stone is paid out.
  const order = (key: string, buyerId: string, status: string, ref: string | null, days: number) => {
    const amount = stones.find((s) => s.key === key)!.price!
    return { stone_id: ids[key], buyer_id: buyerId, amount_inr: amount, commission_inr: commission(amount), status, payment_ref: ref, created_at: ago(days) }
  }
  await must(sb.from('orders').insert([
    order('g2', buyer, 'awaiting_payment', null, 5),
    order('g4', buyer, 'paid', 'DEMO-20261208-4F2A', 8),
    order('p2', collector, 'payout_pending', 'DEMO-20261204-91C7', 11),
    order('d5', collector, 'paid_out', 'DEMO-20261125-7B3E', 19),
  ]).select('id'), 'insert orders')

  // Pending collector applications
  await must(sb.from('collector_applications').insert([
    { full_name: 'Ananya Rao', email: 'ananya.rao@example.com', phone: '+91 98765 43210', business_name: 'Rao & Sons Jewellers', city: 'Hyderabad', note: 'Third-generation jeweller; interested in natural rubies and emeralds.', status: 'pending' },
    { full_name: 'Vikram Jain', email: 'vikram.jain@example.com', phone: '+91 99887 76655', business_name: 'Jain Gem House', city: 'Jaipur', note: 'Private collector of antique-cut diamonds.', status: 'pending' },
  ]).select('id'), 'insert applications')

  console.log(`Seeded: 5 accounts, ${stones.length} stones, 7 enquiries, 4 orders, 2 applications.`)
  console.log('Demo password for every account:', PASSWORD)
}
main().catch((e) => { console.error(e); process.exit(1) })
