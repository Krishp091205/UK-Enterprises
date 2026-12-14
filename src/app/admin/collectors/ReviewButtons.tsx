'use client'

import { useState, useTransition } from 'react'
import { approveApplication, rejectApplication } from './actions'
import { Button } from '@/components/ui/Button'

export function ReviewButtons({ id }: { id: string }) {
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()
  const run = (fn: typeof approveApplication) => start(async () => {
    const r = await fn(id)
    setError('error' in r ? r.error : null)
  })
  return (
    <div className="flex flex-col gap-1">
      <div className="flex gap-2">
        <Button disabled={pending} onClick={() => run(approveApplication)}>Approve</Button>
        <Button variant="outline" disabled={pending} onClick={() => run(rejectApplication)}>Reject</Button>
      </div>
      {error && <p role="alert" className="text-xs text-ruby">{error}</p>}
    </div>
  )
}
