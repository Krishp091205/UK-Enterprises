import { redirect } from 'next/navigation'
import { homeFor, loadProfile } from '@/lib/accounts/auth'

export const metadata = { title: 'Awaiting approval' }

export const instant = false

export default async function PendingPage() {
  const { user, profile, failed } = await loadProfile()
  // A passing fault on the profile read shows the error page; sending them to login looked like being signed out.
  if (failed) throw new Error('Could not load the account')
  if (!profile) redirect(user ? '/login?error=setup_incomplete' : '/login')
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
