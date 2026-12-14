'use client'

import { useEffect, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { finishSetup } from './actions'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'

export function SetPasswordForm() {
  const [ready, setReady] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const started = useRef(false)

  useEffect(() => {
    if (started.current) return
    started.current = true
    const supabase = createClient()
    ;(async () => {
      // Invite links land with ?code= (PKCE) or #access_token=... (implicit).
      const url = new URL(window.location.href)
      const hash = new URLSearchParams(url.hash.slice(1))
      const at = hash.get('access_token')
      const rt = hash.get('refresh_token')
      if (at && rt) {
        // Invite links use the implicit flow; @supabase/ssr's PKCE client does not read the hash.
        const { error } = await supabase.auth.setSession({ access_token: at, refresh_token: rt })
        if (error) setError('This invitation link is invalid or has expired.')
        else window.history.replaceState(null, '', '/set-password')
      }
      const code = url.searchParams.get('code')
      if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code)
        if (error) setError('This invitation link is invalid or has expired.')
        else window.history.replaceState(null, '', '/set-password')
      }
      const { data } = await supabase.auth.getSession()
      if (data.session) setReady(true)
      else setError((e) => e ?? 'This invitation link is invalid or has expired.')
    })()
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
