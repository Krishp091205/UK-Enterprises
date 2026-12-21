'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { saveStone } from '@/app/stone/[id]/actions'

export function UnsaveButton({ stoneId }: { stoneId: string }) {
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()
  return (
    <span className="flex flex-col items-end">
      <button
        type="button" disabled={pending} className="text-sm text-stone hover:text-ruby disabled:opacity-50"
        onClick={() => start(async () => {
          const r = await saveStone(stoneId, false)
          if ('error' in r) return setError(r.error)
          router.refresh()
        })}
      >
        Remove
      </button>
      {error && <span role="status" className="mt-1 text-xs text-ruby">{error}</span>}
    </span>
  )
}
