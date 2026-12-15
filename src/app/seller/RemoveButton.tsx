'use client'

import { useState, useTransition } from 'react'
import { removeStone } from './actions'
import { Button } from '@/components/ui/Button'

export function RemoveButton({ id, title }: { id: string; title: string }) {
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()
  const remove = () => {
    if (!confirm(`Remove "${title}"? This deletes the listing and its files.`)) return
    start(async () => {
      const r = await removeStone(id)
      setError('error' in r ? r.error : null)
    })
  }
  return (
    <div className="flex flex-col items-start gap-1">
      <Button variant="outline" disabled={pending} onClick={remove} aria-label={`Remove ${title}`}>
        {pending ? 'Removing…' : 'Remove'}
      </Button>
      {error && <p role="alert" className="text-xs text-ruby">{error}</p>}
    </div>
  )
}
