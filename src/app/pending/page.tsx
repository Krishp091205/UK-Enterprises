import { redirect } from 'next/navigation'
import { getProfile, homeFor } from '@/lib/auth'

export const instant = false

export default async function PendingPage() {
  const profile = await getProfile()
  if (!profile) redirect('/login')
  if (homeFor(profile) !== '/pending') redirect(homeFor(profile))
  return (
    <section className="mx-auto w-full max-w-xl px-6 py-24">
      <h1 className="font-display text-4xl font-semibold">Your seller account is under review</h1>
      <p className="mt-4 leading-relaxed text-stone">
        An admin will approve your account shortly. You can list stones as soon as it is approved.
        {profile.status === 'rejected' && ' This application was not approved.'}
      </p>
    </section>
  )
}
