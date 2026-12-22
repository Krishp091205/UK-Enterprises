'use client'

import { useState, useTransition } from 'react'
import { submitApplication } from './actions'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'

export function ApplyForm() {
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const [pending, start] = useTransition()

  if (done) {
    return (
      <div className="rounded-md border border-line bg-vault p-8 text-center">
        <h2 className="font-display text-3xl text-gold-bright">Application received</h2>
        <p className="mt-3 text-stone">Our team reviews every application personally. If approved, you will receive an invitation by email to set your password.</p>
      </div>
    )
  }
  return (
    <form
      action={(fd) => start(async () => {
        setError(null)
        const r = await submitApplication(fd)
        if ('error' in r) setError(r.error)
        else setDone(true)
      })}
      className="relative flex flex-col gap-4"
    >
      {error && <p role="alert" className="border-l-2 border-ruby bg-vault px-3 py-2 text-sm text-ruby">{error}</p>}
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor="website">Website</label>
        <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>
      <Input id="full_name" label="Full name" required maxLength={200} autoComplete="name" />
      <Input id="email" label="Email" type="email" required maxLength={200} autoComplete="email" />
      <Input id="phone" label="Phone" type="tel" required maxLength={200} autoComplete="tel" />
      <Input id="business_name" label="Business name" maxLength={200} autoComplete="organization" />
      <Input id="city" label="City" maxLength={200} />
      <div className="flex flex-col gap-1.5">
        <label htmlFor="note" className="text-sm text-stone">Tell us about your collection interests</label>
        <textarea id="note" name="note" rows={4} maxLength={1000} className="rounded-sm border border-line bg-vault px-3 py-2.5 text-ivory focus:border-gold" />
      </div>
      <Button type="submit" disabled={pending} className="mt-2">{pending ? 'Submitting…' : 'Request access'}</Button>
    </form>
  )
}
