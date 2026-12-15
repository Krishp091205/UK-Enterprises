import { redirect } from 'next/navigation'
import { getProfile, homeFor } from '@/lib/auth'

export const metadata = { title: 'Awaiting approval' }

export const instant = false

export default async function PendingPage() {
  const profile = await getProfile()
  if (!profile) redirect('/login')
  if (profile.status === 'approved') redirect(homeFor(profile))
  const rejected = profile.status === 'rejected'
  return (
    <section className="mx-auto w-full max-w-xl px-6 py-24">
      <h1 className="font-display text-4xl font-semibold">
        {rejected ? 'Application not approved' : 'Account under review'}
      </h1>
      <p className="mt-4 leading-relaxed text-stone">
        {rejected
          ? 'Your application was not approved. Contact UK Enterprises for details.'
          : "Your account is under review. We'll email you once it's approved."}
      </p>
    </section>
  )
}
