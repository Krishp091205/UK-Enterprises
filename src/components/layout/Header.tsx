import Link from 'next/link'
import { connection } from 'next/server'
import { getProfile, homeFor } from '@/lib/accounts/auth'
import { signOut } from '@/app/auth/actions'
import { buttonClass } from '@/components/ui/Button'

const navLink = 'text-sm text-stone transition-colors hover:text-gold-bright'

export async function Header() {
  await connection()
  const profile = await getProfile()
  return (
    <header className="border-b border-line">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-8 gap-y-3 px-6 py-5">
        <Link href="/" className="font-display text-2xl font-semibold tracking-wide text-ivory">
          UK <span className="text-gold">Enterprises</span>
        </Link>
        <nav className="flex flex-wrap items-center gap-x-7 gap-y-2">
          <Link href="/catalogue" className={navLink}>Catalogue</Link>
          <Link href="/apply" className={navLink}>Apply as collector</Link>
          {profile ? (
            <>
              <Link href={profile.role === 'buyer' && profile.status === 'approved' ? '/buyer' : homeFor(profile)} className={navLink}>My account</Link>
              <form action={signOut}>
                <button className={buttonClass('outline')}>Sign out</button>
              </form>
            </>
          ) : (
            <Link href="/login" className={buttonClass('outline')}>Login</Link>
          )}
        </nav>
      </div>
    </header>
  )
}
