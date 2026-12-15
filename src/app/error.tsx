'use client'

import { buttonClass } from '@/components/ui/Button'

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto w-full max-w-2xl px-6 py-24 text-center">
      <h1 className="font-display text-4xl font-semibold">This page could not be loaded</h1>
      <p role="alert" className="mt-3 text-stone">Something went wrong on our side. Try again in a moment.</p>
      <button type="button" onClick={reset} className={`${buttonClass('outline')} mt-8`}>Try again</button>
    </div>
  )
}
