'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { finishSetup } from './actions'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'

export function SetPasswordForm() {
  const [ready, setReady] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const supabase = createClient()
    let cancelled = false
    ;(async () => {
      // Invite links land with ?code= (PKCE) or #access_token=... (implicit); the
      // browser client detects the hash itself, so only the code needs exchanging.
      const code = new URL(window.location.href).searchParams.get('code')
      if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code)
        if (error && !cancelled) setError('This invitation link is invalid or has expired.')
        window.history.replaceState(null, '', '/set-password')
      }
      const { data } = await supabase.auth.getSession()
      if (cancelled) return
      if (data.session) setReady(true)
      else setError((e) => e ?? 'This invitation link is invalid or has expired.')
    })()
    return () => { cancelled = true }
  }, [])

  async function onSubmit(fd: FormData) {
    const password = String(fd.get('password') ?? '')
    if (password.length < 8) return setError('Password must be at least 8 characters.')
    setBusy(true); setError(null)
    const supabase = createClient()
    const { error } = await supabase.auth.updateUser({ password })
    if (error) { setBusy(false); return setError(error.message) }
    await finishSetup()
  }

  return (
    <>
      {error && <p role="alert" className="mt-5 border-l-2 border-ruby bg-vault px-3 py-2 text-sm text-ruby">{error}</p>}
      {ready && (
        <form action={onSubmit} className="mt-6 flex flex-col gap-4">
          <Input id="password" label="New password (8+ characters)" type="password" required minLength={8} autoComplete="new-password" />
          <Button type="submit" disabled={busy} className="mt-2">Set password</Button>
        </form>
      )}
    </>
  )
}
