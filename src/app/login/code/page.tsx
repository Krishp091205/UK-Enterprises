import Link from 'next/link'
import { cookies } from 'next/headers'
import { requestCode, verifyCode } from './actions'
import { message } from '@/lib/messages'
import { codeKind } from '@/lib/loginCode'
import { AuthCard } from '@/components/AuthCard'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'

export const metadata = { title: 'Log in with a code' }

export const instant = false

const TITLES = { email: 'Log in with a code', invite: 'Accept your invitation', signup: 'Confirm your email', recovery: 'Reset your password' }

export default async function LoginCodePage({ searchParams }: PageProps<'/login/code'>) {
  const { error, notice, kind: k } = await searchParams
  const kind = codeKind(k)
  const remembered = (await cookies()).get('login_email')?.value ?? ''
  // A code from an invite, confirmation or reset email is already in hand; a plain login code may still need asking for.
  const haveCode = kind !== 'email' || !!remembered || notice === 'code_sent'
  return (
    <AuthCard title={TITLES[kind]} error={message(error)} notice={message(notice)}>
      {haveCode && (
        <form action={verifyCode} className="flex flex-col gap-4">
          <input type="hidden" name="kind" value={kind} />
          <Input id="email" label="Username (your email)" type="email" required autoComplete="email" defaultValue={remembered} />
          <Input id="code" label="Code from the email" required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 \-]{6,14}" placeholder="123456" />
          <Button type="submit" className="mt-2">{kind === 'email' ? 'Log in' : 'Continue'}</Button>
        </form>
      )}
      {kind === 'email' && (
        <form action={requestCode} className={`flex flex-col gap-4 ${haveCode ? 'mt-8 border-t border-line pt-6' : ''}`}>
          {haveCode
            ? <input type="hidden" name="email" value={remembered} />
            : <Input id="email" label="Username (your email)" type="email" required autoComplete="email" />}
          {haveCode && <p className="text-sm text-stone">No code, or it expired?</p>}
          <Button type="submit" variant={haveCode ? 'outline' : 'gold'}>{haveCode ? 'Send a new code' : 'Email me a code'}</Button>
        </form>
      )}
      <p className="mt-6 text-sm text-stone">
        <Link href="/login" className="text-gold hover:text-gold-bright">Log in with a password instead</Link>
      </p>
    </AuthCard>
  )
}
