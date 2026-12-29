import Link from 'next/link'
import { notFound } from 'next/navigation'
import { NewStoneForm } from '../../new/NewStoneForm'
import { requireRole } from '@/lib/accounts/auth'
import { createClient } from '@/lib/supabase/server'
import { isUuid } from '@/lib/shared/format'
import type { NewStone } from '@/lib/stones/sellerStone'

export const metadata = { title: 'Edit listing' }

export const instant = false

export default async function EditStonePage({ params }: PageProps<'/seller/[id]/edit'>) {
  const profile = await requireRole('seller')
  const { id } = await params
  if (!isUuid(id)) notFound()
  const supabase = await createClient()
  const { data: stone, error } = await supabase.from('stones')
    .select('id,title,category,nature,carat,clarity,colour,cut,price_inr,photos,certificate_path,cert_lab,cert_number,status')
    .eq('id', id).eq('seller_id', profile.id).in('status', ['pending_check', 'rejected']).maybeSingle()
  // An invalid uuid is a "not found"; any other error is a real failure.
  if (error && error.code !== '22P02') throw new Error('Could not load stone')
  if (!stone) notFound()
  return (
    <div className="mx-auto w-full max-w-2xl px-6 py-14">
      <Link href="/seller" className="text-sm text-stone hover:text-gold-bright">Back to your stones</Link>
      <h1 className="mt-4 font-display text-5xl font-semibold leading-tight">Edit stone</h1>
      <p className="mt-3 mb-10 leading-relaxed text-stone">
        {stone.status === 'rejected'
          ? 'Saving sends this stone back for a factory check.'
          : 'This stone is still waiting for its factory check.'}
      </p>
      <NewStoneForm stone={{ ...(stone as NewStone), id: stone.id, photos: (stone.photos as string[] | null) ?? [] }} />
    </div>
  )
}
