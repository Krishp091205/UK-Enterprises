'use client'

import Link from 'next/link'
import { useState, useTransition } from 'react'
import { Button } from '@/components/ui/Button'
import { formatINR } from '@/lib/format'
import { payDemo, type PayMethod } from './actions'

const TABS: { id: PayMethod; label: string }[] = [
  { id: 'upi', label: 'UPI' },
  { id: 'card', label: 'Card' },
  { id: 'netbanking', label: 'Net banking' },
]
const BANKS = ['State Bank of India', 'HDFC Bank', 'ICICI Bank', 'Axis Bank', 'Kotak Mahindra Bank']
const field = 'w-full rounded-sm border border-line bg-vault px-3 py-2.5 text-ivory placeholder:text-stone/80 focus:border-gold'

function Field({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm text-stone">{label}</label>
      {children}
    </div>
  )
}

// Details typed here are checked for shape only and are never sent to the server or stored.
function validate(method: PayMethod, v: Record<string, string>): string | null {
  if (method === 'upi' && !/^[\w.\-]{2,}@[a-zA-Z]{2,}$/.test(v.upi?.trim() ?? '')) return 'Enter a UPI ID like name@bank.'
  if (method === 'card') {
    if (!/^\d{16}$/.test((v.number ?? '').replace(/\s/g, ''))) return 'Enter a 16-digit card number.'
    if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(v.expiry ?? '')) return 'Enter the expiry as MM/YY.'
    if (!/^\d{3,4}$/.test(v.cvv ?? '')) return 'Enter the 3 or 4 digit CVV.'
    if (!(v.name ?? '').trim()) return 'Enter the name on the card.'
  }
  if (method === 'netbanking' && !v.bank) return 'Choose your bank.'
  return null
}

export function CheckoutForm({ orderId, amount }: { orderId: string; amount: number }) {
  const [method, setMethod] = useState<PayMethod>('upi')
  const [vals, setVals] = useState<Record<string, string>>({ bank: BANKS[0] })
  const [error, setError] = useState<string | null>(null)
  const [ref, setRef] = useState<string | null>(null)
  const [pending, start] = useTransition()
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setVals((p) => ({ ...p, [k]: e.target.value }))

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const problem = validate(method, vals)
    if (problem) return setError(problem)
    setError(null)
    start(async () => {
      // A dropped connection rejects the call; the payment may or may not have gone through, so say so.
      const r = await payDemo(orderId, method).catch(() => ({ error: 'The connection dropped. Check your dashboard to see whether the payment went through before trying again.' }))
      if ('error' in r) return setError(r.error)
      setRef(r.ref)
    })
  }

  if (ref) {
    return (
      <div role="status" className="rounded-md border border-emerald/60 bg-vault p-8">
        <p className="font-display text-4xl font-semibold text-emerald">Payment received</p>
        <p className="mt-3 text-stone">Thank you. Your stone is now yours; we will arrange the handover.</p>
        <p className="mt-6 text-sm text-stone">Payment reference</p>
        <p className="font-display text-3xl tracking-wider text-gold-bright">{ref}</p>
        <Link href="/buyer" className="mt-8 inline-block text-gold hover:text-gold-bright">Back to your dashboard</Link>
      </div>
    )
  }

  return (
    <form onSubmit={submit} noValidate autoComplete="off" className="rounded-md border border-line bg-vault p-6 sm:p-8">
      <div role="tablist" aria-label="Payment method" className="flex border-b border-line">
        {TABS.map((t) => (
          <button
            key={t.id} type="button" role="tab" aria-selected={method === t.id} onClick={() => { setMethod(t.id); setError(null) }}
            className={`-mb-px border-b-2 px-5 py-3 text-sm font-semibold transition-colors ${method === t.id ? 'border-gold text-gold-bright' : 'border-transparent text-stone hover:text-ivory'}`}
          >{t.label}</button>
        ))}
      </div>

      <div role="tabpanel" className="mt-6 flex flex-col gap-4">
        {method === 'upi' && (
          <Field id="upi" label="UPI ID">
            <input id="upi" className={field} placeholder="name@bank" value={vals.upi ?? ''} onChange={set('upi')} />
          </Field>
        )}
        {method === 'card' && (
          <>
            <Field id="number" label="Card number">
              <input id="number" inputMode="numeric" className={field} placeholder="1234 5678 9012 3456" value={vals.number ?? ''} onChange={set('number')} />
            </Field>
            <div className="grid grid-cols-2 gap-4">
              <Field id="expiry" label="Expiry">
                <input id="expiry" className={field} placeholder="MM/YY" value={vals.expiry ?? ''} onChange={set('expiry')} />
              </Field>
              <Field id="cvv" label="CVV">
                <input id="cvv" type="password" inputMode="numeric" className={field} placeholder="123" value={vals.cvv ?? ''} onChange={set('cvv')} />
              </Field>
            </div>
            <Field id="name" label="Name on card">
              <input id="name" className={field} value={vals.name ?? ''} onChange={set('name')} />
            </Field>
          </>
        )}
        {method === 'netbanking' && (
          <Field id="bank" label="Your bank">
            <select id="bank" className={field} value={vals.bank} onChange={set('bank')}>
              {BANKS.map((b) => <option key={b}>{b}</option>)}
            </select>
          </Field>
        )}
      </div>

      {error && <p role="alert" className="mt-5 border-l-2 border-ruby pl-3 text-sm text-ruby">{error}</p>}
      <Button type="submit" disabled={pending} className="mt-7 w-full py-3.5 text-base">
        {pending ? 'Processing…' : `Pay ${formatINR(amount)}`}
      </Button>
      <p className="mt-3 text-center text-xs text-stone">These details are not stored or sent anywhere.</p>
    </form>
  )
}
