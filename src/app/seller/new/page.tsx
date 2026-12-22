import Link from 'next/link'
import { NewStoneForm } from './NewStoneForm'
import { requireRole } from '@/lib/auth'

export const metadata = { title: 'New listing' }

export const instant = false

export default async function NewStonePage() {
  await requireRole('seller')
  return (
    <div className="mx-auto w-full max-w-2xl px-6 py-14">
      <Link href="/seller" className="text-sm text-stone hover:text-gold-bright">Back to your stones</Link>
      <h1 className="mt-4 font-display text-4xl font-semibold leading-tight sm:text-5xl">Add a stone</h1>
      <p className="mt-3 mb-10 leading-relaxed text-stone">
        Every stone goes through a factory check before it appears in the catalogue. You can follow its status on your dashboard.
      </p>
      <NewStoneForm />
    </div>
  )
}
