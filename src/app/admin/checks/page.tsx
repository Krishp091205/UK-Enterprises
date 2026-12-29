import { requireRole } from '@/lib/accounts/auth'
import { Placeholder } from '@/components/catalogue/StoneCard'
import { certLabName } from '@/lib/stones/certificates'
import { formatINR } from '@/lib/shared/format'
import { ownPaths, signCertificate, signPhotos } from '@/lib/stones/stoneData'
import { createClient } from '@/lib/supabase/server'
import { CheckControls } from '../AdminControls'

export const metadata = { title: 'Admin · Stone checks' }

export const instant = false

type S = {
  id: string; seller_id: string; title: string; category: string; nature: string; carat: number
  clarity: string | null; colour: string | null; cut: string | null; price_inr: number | null
  photos: string[] | null; certificate_path: string | null; cert_lab: string | null; cert_number: string | null; revision: number
}

// Each stone signs several file links, so the queue is shown oldest first in batches.
const CHECKS_SHOWN = 30

export default async function ChecksPage() {
  await requireRole('admin')
  const supabase = await createClient()
  const { data, error, count } = await supabase.from('stones')
    .select('id,seller_id,title,category,nature,carat,clarity,colour,cut,price_inr,photos,certificate_path,cert_lab,cert_number,revision', { count: 'exact' })
    .eq('status', 'pending_check').order('created_at').limit(CHECKS_SHOWN)
  if (error) throw error
  const stones = ((data ?? []) as S[]).map((s) => ({ ...s, photos: ownPaths(s.photos, s.seller_id) }))
  const urls = await signPhotos(stones.flatMap((s) => s.photos), 300)
  const certs = new Map<string, string>()
  await Promise.all(stones.map(async (s) => {
    if (!s.certificate_path || !s.certificate_path.startsWith(`${s.seller_id}/`) || s.certificate_path.includes('..')) return
    const c = await signCertificate(s.certificate_path, 300)
    if (c) certs.set(s.id, c)
  }))
  const spec = (s: S) => [
    ['Category', s.category], ['Nature', s.nature.replace('_', ' ')], ['Weight', `${s.carat} ct`],
    ['Clarity', s.clarity ?? '-'], ['Colour', s.colour ?? '-'], ['Cut', s.cut ?? '-'], ['Asking price', formatINR(s.price_inr)],
    ['Certificate lab', certLabName(s.cert_lab) ?? '-'], ['Report number', s.cert_number ?? '-'],
  ]
  return (
    <section className="mx-auto w-full max-w-6xl px-6 py-12">
      <h1 className="font-display text-4xl font-semibold">Stone checks ({count ?? stones.length})</h1>
      <p className="mt-2 text-stone">Compare the photos and certificate with the grading, and the lab and report number with the certificate, then verify or reject. Verified stones with a certificate show a Certified badge.</p>
      {(count ?? 0) > stones.length && <p className="mt-1 text-sm text-stone">Showing the oldest {stones.length}. The rest appear as these are done.</p>}
      {stones.length === 0 ? (
        <p className="mt-8 border border-line px-6 py-10 text-stone">No stones are waiting for a check.</p>
      ) : (
        <ul className="mt-8 flex flex-col gap-6">
          {stones.map((s) => (
            <li key={s.id} className="grid gap-6 border border-line bg-vault p-5 lg:grid-cols-[1fr_1fr_18rem]">
              <div>
                <h2 className="font-display text-2xl font-semibold">{s.title}</h2>
                <div className="mt-3 flex flex-wrap gap-2">
                  {s.photos.length === 0 && <Placeholder className="h-24 w-20" />}
                  {s.photos.map((p) => urls.get(p) ? (
                    <a key={p} href={urls.get(p)} target="_blank" rel="noreferrer" className="block h-24 w-20 overflow-hidden border border-line">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={urls.get(p)} alt={`${s.title} photo`} className="h-full w-full object-cover" />
                    </a>
                  ) : null)}
                </div>
                {s.photos.some((p) => !urls.get(p)) && (
                  <p className="mt-3 text-sm text-ruby">{s.photos.filter((p) => !urls.get(p)).length} of {s.photos.length} photos could not be opened. Do not verify until every photo shows.</p>
                )}
                {certs.get(s.id)
                  ? <a href={certs.get(s.id)} target="_blank" rel="noreferrer" className="mt-4 inline-block text-sm text-gold-bright underline underline-offset-4">Open certificate</a>
                  : <p className="mt-4 text-sm text-ruby">No certificate on file.</p>}
              </div>
              <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-1.5 text-sm self-start">
                {spec(s).map(([k, v]) => (<div key={k} className="contents"><dt className="text-stone">{k}</dt><dd className={k === 'Report number' ? '' : 'capitalize'}>{v}</dd></div>))}
              </dl>
              <CheckControls key={`${s.id}-${s.revision}`} id={s.id} revision={s.revision} />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
