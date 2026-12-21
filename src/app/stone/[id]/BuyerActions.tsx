'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/Button'
import { reserve, saveStone, sendEnquiry } from './actions'

export function BuyerActions({ stoneId, canReserve, holdHours, saved: savedAtStart }: { stoneId: string; canReserve: boolean; holdHours: number; saved: boolean }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [message, setMessage] = useState('')
  const [notice, setNotice] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  const [pending, start] = useTransition()
  const [saved, setSaved] = useState(savedAtStart)

  function toggleSave() {
    start(async () => {
      const r = await saveStone(stoneId, !saved)
      if ('error' in r) return setNotice({ kind: 'error', text: r.error })
      setSaved(!saved)
      setNotice({ kind: 'ok', text: saved ? 'Removed from your saved stones.' : 'Saved. Find it under Saved stones on your dashboard.' })
    })
  }

  function send() {
    start(async () => {
      const r = await sendEnquiry(stoneId, message)
      if ('error' in r) return setNotice({ kind: 'error', text: r.error })
      setMessage('')
      setOpen(false)
      setNotice({ kind: 'ok', text: 'Enquiry sent. Our team will reply on your dashboard.' })
    })
  }

  function hold() {
    start(async () => {
      const r = await reserve(stoneId)
      if ('error' in r) return setNotice({ kind: 'error', text: r.error })
      setNotice({ kind: 'ok', text: `Stone reserved for you for ${holdHours} hours. Track it on your dashboard.` })
      router.refresh()
    })
  }

  return (
    <div>
      <div className="flex flex-wrap gap-3">
        <Button type="button" variant="outline" disabled={pending} onClick={() => setOpen((o) => !o)} aria-expanded={open}>Enquire</Button>
        {canReserve && <Button type="button" disabled={pending} onClick={hold}>Reserve</Button>}
        <Button type="button" variant="outline" disabled={pending} onClick={toggleSave} aria-pressed={saved}>{saved ? 'Saved' : 'Save'}</Button>
      </div>
      {open && (
        <div className="mt-4 flex flex-col gap-2">
          <label htmlFor="enquiry" className="text-sm text-stone">Your message</label>
          <textarea
            id="enquiry" rows={4} maxLength={1000} value={message} onChange={(e) => setMessage(e.target.value)}
            className="rounded-sm border border-line bg-vault px-3 py-2.5 text-ivory focus:border-gold"
          />
          <div className="flex items-center justify-between">
            <span className="text-xs text-stone">{message.length}/1000</span>
            <Button type="button" disabled={pending || message.trim().length === 0} onClick={send}>Send enquiry</Button>
          </div>
        </div>
      )}
      {notice && (
        <p role="status" className={`mt-4 border-l-2 pl-3 text-sm ${notice.kind === 'ok' ? 'border-emerald text-emerald' : 'border-ruby text-ruby'}`}>{notice.text}</p>
      )}
    </div>
  )
}
