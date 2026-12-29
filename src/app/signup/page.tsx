import Link from 'next/link'
import { signUp } from '@/app/auth/actions'
import { message } from '@/lib/accounts/messages'
import { AuthCard } from '@/components/ui/AuthCard'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'

export const metadata = { title: 'Create an account' }

export const instant = false

export default async function SignupPage({ searchParams }: PageProps<'/signup'>) {
  const { error } = await searchParams
  return (
    <AuthCard title="Create an account" error={message(error)}>
      <form action={signUp} className="flex flex-col gap-4">
        <Input id="full_name" label="Full name" required autoComplete="name" />
        <Input id="business_name" label="Business name" autoComplete="organization" />
        <Input id="email" label="Email" type="email" required autoComplete="email" />
        <Input id="password" label="Password (8+ characters)" type="password" required minLength={8} autoComplete="new-password" />
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm text-stone">I want to</legend>
          <label className="flex items-center gap-2"><input type="radio" name="role" value="buyer" defaultChecked className="accent-gold" /> Buy stones</label>
          <label className="flex items-center gap-2"><input type="radio" name="role" value="seller" className="accent-gold" /> Sell stones (needs admin approval)</label>
        </fieldset>
        <Button type="submit" className="mt-2">Create account</Button>
      </form>
      <p className="mt-5 text-sm text-stone">
        Already registered? <Link href="/login" className="text-gold hover:text-gold-bright">Log in</Link>
      </p>
    </AuthCard>
  )
}
