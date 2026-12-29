'use client'

import { useState, useTransition } from 'react'
import { Button } from '@/components/ui/Button'
import { formatINR } from '@/lib/shared/format'
import { startOnlinePayment } from './actions'

// Sends the buyer to the payment provider's own page. Card and bank details are typed there, never on this site.
export function OnlineCheckout({ orderId, amount }: { orderId: string; amount: number }) {
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  return (
    <div className="border border-line bg-vault p-8">
      <p className="font-display text-3xl font-semibold">Pay online</p>
      <p className="mt-3 leading-relaxed text-stone">
        Pay {formatINR(amount)} by UPI, card or net banking on Razorpay&apos;s secure page. Once the payment arrives, UK Enterprises confirms it and marks this order paid.
      </p>
      <Button
        className="mt-6"
        disabled={pending}
        onClick={() => start(async () => {
          setError(null)
          const r = await startOnlinePayment(orderId)
          if ('url' in r) window.location.assign(r.url)
          else setError(r.error)
        })}
      >
        {pending ? 'Opening the payment page...' : `Pay ${formatINR(amount)} online`}
      </Button>
      {error && <p role="alert" className="mt-3 text-sm text-ruby">{error}</p>}
    </div>
  )
}
