import Link from 'next/link'
import { signIn, signInDemo } from '@/app/auth/actions'
import { message } from '@/lib/messages'
import { AuthCard } from '@/components/AuthCard'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { DEMO_ACCOUNTS, demoEnabled, type DemoKey } from '@/lib/demo'

export const metadata = { title: 'Sign in' }

export const instant = false

export default async function LoginPage({ searchParams }: PageProps<'/login'>) {
  const { error, notice } = await searchParams
  return (
    <AuthCard title="Log in" error={message(error)} notice={message(notice)}>
      <form action={signIn} className="flex flex-col gap-4">
        <Input id="email" label="Email" type="email" required autoComplete="email" />
        <Input id="password" label="Password" type="password" required autoComplete="current-password" />
        <Button type="submit" className="mt-2">Log in</Button>
      </form>
      <p className="mt-5 text-sm text-stone">
        <Link href="/login/code" className="text-gold hover:text-gold-bright">Log in with a code from your email</Link>
      </p>
      <p className="mt-2 text-sm text-stone">
        New here? <Link href="/signup" className="text-gold hover:text-gold-bright">Create an account</Link>
      </p>
      {demoEnabled() && (
        <div className="mt-10 border-t border-line pt-6">
          <p className="mb-3 text-sm text-stone">Demo mode: sign in with a sample account.</p>
          <form action={signInDemo} className="grid grid-cols-2 gap-3">
            {(Object.keys(DEMO_ACCOUNTS) as DemoKey[]).map((k) => (
              <Button key={k} name="account" value={k} variant="outline">{DEMO_ACCOUNTS[k].label}</Button>
            ))}
          </form>
        </div>
      )}
    </AuthCard>
  )
}
