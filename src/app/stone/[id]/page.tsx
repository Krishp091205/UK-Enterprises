import Link from 'next/link'
import { cache } from 'react'
import { notFound } from 'next/navigation'
import { Placeholder, natureLabel } from '@/components/catalogue/StoneCard'
import { buttonClass } from '@/components/ui/Button'
import { formatINR, isUuid } from '@/lib/shared/format'
import { shownPhotos } from '@/lib/stones/photos'
import { createClient } from '@/lib/supabase/server'
import { getProfile } from '@/lib/accounts/auth'
import { RESERVATION_HOURS, releaseExpiredReservations } from '@/lib/orders/reservations'
import { BuyerActions } from './BuyerActions'
import { certificateOf, signCertificate, signPhotos } from '@/lib/stones/stoneData'
import { canSeeCertificate, certBadge, certLabName } from '@/lib/stones/certificates'

export const instant = false

// listed_stones (migrations 0020, 0021) has no seller_id, check_note, certificate_path or report number, and keeps
// only own-folder photo paths.
const COLUMNS =
  'id,title,tier,category,nature,carat,clarity,colour,cut,price_inr,photos,has_certificate,cert_lab,status,seller_label'

// One query per visit, shared by the tab title and the page.
const loadStone = cache(async (id: string) => {
  const supabase = await createClient() // listed_stones: collector-tier rows are invisible to non-collectors
  if (!isUuid(id)) return { supabase, stone: null }
  await releaseExpiredReservations()
  const { data: stone, error } = await supabase
    .from('listed_stones').select(COLUMNS).eq('id', id).in('status', ['verified', 'reserved']).maybeSingle()
  // An invalid uuid is a "not found"; any other error is a real failure.
  if (error && error.code !== '22P02') throw new Error('Could not load stone')
  return { supabase, stone }
})

export async function generateMetadata({ params }: PageProps<'/stone/[id]'>) {
  const { stone } = await loadStone((await params).id)
  return { title: stone?.title ?? 'Stone' }
}

export default async function StonePage({ params }: PageProps<'/stone/[id]'>) {
  const { id } = await params
  const { supabase, stone } = await loadStone(id)
  if (!stone) notFound()

  const { data: { user } } = await supabase.auth.getUser()
  const profile = user ? await getProfile() : null
  const photos = (stone.photos as string[] | null) ?? []
  const shown = shownPhotos(photos, await signPhotos(photos))
  let certUrl: string | null = null
  let certNumber: string | null = null
  const hasCert = stone.has_certificate === true
  const certified = certBadge(stone)
  const labName = hasCert ? certLabName(stone.cert_lab) : null
  // Certificates are for approved accounts only (spec: signed URLs, never public). The path itself never leaves the server.
  if (canSeeCertificate(profile) && hasCert) {
    const cert = await certificateOf(stone.id)
    if (cert) {
      certUrl = await signCertificate(cert.path, 60)
      certNumber = cert.number
    }
  }

  const reserved = stone.status === 'reserved'
  const isBuyer = profile?.role === 'buyer' && profile.status === 'approved'
  // RLS shows a buyer only their own saves; a failed read shows the button as not saved.
  const { data: savedRow } = isBuyer
    ? await supabase.from('saved_stones').select('stone_id').eq('buyer_id', profile.id).eq('stone_id', stone.id).maybeSingle()
    : { data: null }
  const specs: [string, string | number][] = [
    ['Category', stone.category.charAt(0).toUpperCase() + stone.category.slice(1)],
    ['Nature', natureLabel[stone.nature] ?? stone.nature],
    ['Carat', stone.carat],
    ...(stone.clarity ? [['Clarity', stone.clarity] as [string, string]] : []),
    ...(stone.colour ? [['Colour', stone.colour] as [string, string]] : []),
    ...(stone.cut ? [['Cut', stone.cut] as [string, string]] : []),
    ...(labName ? [['Certificate', labName] as [string, string]] : []),
    ...(certNumber ? [['Report number', certNumber] as [string, string]] : []),
  ]

  return (
    <div className="mx-auto w-full max-w-6xl px-6 py-14">
      <Link href="/catalogue" className="text-sm text-stone hover:text-gold-bright">Back to catalogue</Link>
      <div className="mt-6 grid gap-12 lg:grid-cols-[1.1fr_1fr]">
        <div className="flex flex-col gap-4">
          {shown.length === 0 ? (
            <Placeholder className="aspect-[4/5] border border-line" />
          ) : (
            shown.map(({ path, url }, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={path} src={url} alt={`${stone.title}, photo ${i + 1}`} className="w-full border border-line object-cover" />
            ))
          )}
        </div>
        <div className="lg:sticky lg:top-8 lg:self-start">
          <div className="flex flex-wrap gap-2">
            <span className="border border-emerald px-2 py-1 text-xs font-semibold text-emerald">Factory verified</span>
            {stone.tier === 'collector' && <span className="bg-gold px-2 py-1 text-xs font-semibold text-ink">Collector Reserve</span>}
            {reserved && <span className="border border-ruby px-2 py-1 text-xs font-semibold text-ruby">Reserved</span>}
            {certified && <span className="border border-emerald px-2 py-1 text-xs font-semibold text-emerald">{certified}</span>}
          </div>
          <h1 className="mt-4 font-display text-5xl font-semibold leading-tight">{stone.title}</h1>
          <p className="mt-4 font-display text-4xl text-gold-bright">{formatINR(stone.price_inr)}</p>
          <p className="mt-1 text-sm text-stone">Sold by {stone.seller_label}</p>

          <dl className="mt-8 border-t border-line">
            {specs.map(([k, v]) => (
              <div key={k} className="flex justify-between border-b border-line py-3">
                <dt className="text-stone">{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>

          <div className="mt-6 text-sm">
            {certUrl ? (
              <a href={certUrl} target="_blank" rel="noreferrer" className="text-gold hover:text-gold-bright">View certificate (link expires in 1 minute)</a>
            ) : hasCert && !user ? (
              <Link href="/login" className="text-gold hover:text-gold-bright">Log in to view certificate</Link>
            ) : hasCert && profile?.status !== 'approved' ? (
              <span className="text-stone">Certificates are shown once your account is approved</span>
            ) : (
              <span className="text-stone">No certificate on file</span>
            )}
          </div>

          <div className="mt-8">
            {!user ? (
              <div className="flex flex-wrap gap-3">
                <Link href="/login" className={buttonClass('outline')}>Enquire</Link>
                {!reserved && <Link href="/login" className={buttonClass()}>Reserve</Link>}
              </div>
            ) : isBuyer ? (
              <BuyerActions stoneId={stone.id} canReserve={!reserved} holdHours={RESERVATION_HOURS} saved={savedRow !== null} />
            ) : null}
          </div>
        </div>
      </div>
    </div>
  )
}
