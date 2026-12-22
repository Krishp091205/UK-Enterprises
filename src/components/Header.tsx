import Link from 'next/link'
import { connection } from 'next/server'
import { getProfile, homeFor } from '@/lib/auth'
import { signOut } from '@/app/auth/actions'
import { buttonClass } from '@/components/ui/Button'
import { NavMenu } from '@/components/NavMenu'

const link = 'text-sm font-medium text-ink/75 transition-colors hover:text-ink'

export async function Header() {
  await connection()
  const profile = await getProfile()
  const account = profile
    ? (profile.role === 'buyer' && profile.status === 'approved' ? '/buyer' : homeFor(profile))
    : null
  return (
    <header className="on-white relative z-30 bg-white text-ink">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-5 sm:px-6">
        <Link href="/" className="whitespace-nowrap font-wordmark text-xl sm:text-2xl font-semibold tracking-wide">
          UK <span className="text-gold-deep">Enterprises</span>
        </Link>
        <NavMenu signedIn={!!account} />
        <div className="flex items-center gap-3 max-lg:ml-auto sm:gap-4">
          {account ? (
            <>
              <Link href={account} className={`${link} whitespace-nowrap`}><span className="max-sm:hidden">My account</span><span className="sm:hidden">Account</span></Link>
              <form action={signOut}>
                <button className="whitespace-nowrap rounded-sm border border-ink/20 px-2.5 py-1.5 text-sm sm:px-3 font-semibold hover:border-ink">Sign out</button>
              </form>
            </>
          ) : (
            <>
              <Link href="/login" className={link}>Login</Link>
              <Link href="/signup" className={`${link} max-lg:hidden`}>Register</Link>
            </>
          )}
          <Link href="/catalogue" className={`${buttonClass()} px-3.5! py-2! max-lg:hidden`}>Browse catalogue</Link>
        </div>
      </div>
    </header>
  )
}
