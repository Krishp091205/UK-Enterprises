'use client'

import { useState, useTransition } from 'react'
import { Button } from '@/components/ui/Button'
import {
  approveSeller, cancelOrder, confirmPayment, createOrder, createPrivateSupplier, markPayout, rejectStone,
  releaseReservation, replyEnquiry, verifyStone,
} from './actions'

type Result = { ok: true } | { error: string }
const field = 'rounded-sm border border-line bg-ink px-3 py-2 text-sm text-ivory placeholder:text-stone/80 focus:border-gold'

function useRun() {
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const [pending, start] = useTransition()
  const run = (fn: () => Promise<Result>, ok?: string) =>
    start(async () => {
      const r = await fn()
      setError('error' in r ? r.error : null)
      setDone('error' in r ? null : (ok ?? null))
    })
  const msg = (
    <>
      {error && <p role="alert" className="text-xs text-ruby">{error}</p>}
      {done && <p role="status" className="text-xs text-emerald">{done}</p>}
    </>
  )
  return { run, pending, msg }
}

export function SellerButtons({ id }: { id: string }) {
  const { run, pending, msg } = useRun()
  return (
    <div className="flex flex-col gap-1">
      <div className="flex gap-2">
        <Button disabled={pending} onClick={() => run(() => approveSeller(id, true))}>Approve</Button>
        <Button variant="outline" disabled={pending} onClick={() => run(() => approveSeller(id, false))}>Reject</Button>
      </div>
      {msg}
    </div>
  )
}

export function SupplierForm() {
  const { run, pending, msg } = useRun()
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  return (
    <form
      className="flex flex-wrap items-end gap-3"
      onSubmit={(e) => {
        e.preventDefault()
        run(async () => {
          const r = await createPrivateSupplier(email, name)
          if ('ok' in r) { setEmail(''); setName('') }
          return r
        }, 'Invite sent. The supplier sets a password from the email.')
      }}
    >
      <label className="flex flex-col gap-1 text-sm text-stone">Supplier name
        <input className={field} value={name} onChange={(e) => setName(e.target.value)} required maxLength={200} />
      </label>
      <label className="flex flex-col gap-1 text-sm text-stone">Email
        <input className={field} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required maxLength={200} />
      </label>
      <Button disabled={pending}>Invite supplier</Button>
      <div className="basis-full">{msg}</div>
    </form>
  )
}

export function CheckControls({ id, revision }: { id: string; revision: number }) {
  const { run, pending, msg } = useRun()
  const [tier, setTier] = useState<'open' | 'collector'>('open')
  const [note, setNote] = useState('')
  return (
    <div className="flex flex-col gap-3">
      <label className="flex flex-col gap-1 text-sm text-stone">Visible to
        <select className={field} value={tier} onChange={(e) => setTier(e.target.value as 'open' | 'collector')}>
          <option value="open">All buyers</option>
          <option value="collector">Collectors only</option>
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm text-stone">Note (required to reject)
        <textarea className={field} rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      <div className="flex gap-2">
        <Button disabled={pending} onClick={() => run(() => verifyStone(id, tier, note, revision))}>Verify</Button>
        <Button variant="outline" disabled={pending} onClick={() => run(() => rejectStone(id, note))}>Reject</Button>
      </div>
      {msg}
    </div>
  )
}

export function EnquiryControls({ id, price, hasOrderPrice, current }: { id: string; price: number | null; hasOrderPrice: boolean; current: string | null }) {
  const reply = useRun()
  const order = useRun()
  const [text, setText] = useState(current ?? '')
  const [amount, setAmount] = useState(price !== null ? String(price) : '')
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <label htmlFor={`r-${id}`} className="text-sm text-stone">Reply to buyer</label>
        <textarea id={`r-${id}`} className={field} rows={2} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} />
        <div><Button variant="outline" disabled={reply.pending} onClick={() => reply.run(() => replyEnquiry(id, text), 'Reply sent.')}>Send reply</Button></div>
        {reply.msg}
      </div>
      <form
        className="flex flex-wrap items-end gap-3 border-t border-line pt-4"
        onSubmit={(e) => { e.preventDefault(); order.run(() => createOrder(id, Number(amount))) }}
      >
        <label className="flex flex-col gap-1 text-sm text-stone">Order amount (₹)
          <input className={`${field} w-44`} inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} required />
        </label>
        <Button disabled={order.pending}>Create order</Button>
        {!hasOrderPrice && <span className="text-xs text-stone">No listed price. Enter the agreed amount.</span>}
        <div className="basis-full">{order.msg}</div>
      </form>
    </div>
  )
}

export function ReleaseButton({ stoneId }: { stoneId: string }) {
  const { run, pending, msg } = useRun()
  return (
    <div className="flex flex-col gap-1">
      <Button variant="outline" disabled={pending} onClick={() => run(() => releaseReservation(stoneId))}>Release</Button>
      {msg}
    </div>
  )
}

export function PayoutButton({ orderId, label }: { orderId: string; label: string }) {
  const { run, pending, msg } = useRun()
  return (
    <div className="flex flex-col gap-1">
      <Button disabled={pending} onClick={() => run(() => markPayout(orderId))}>{label}</Button>
      {msg}
    </div>
  )
}

export function AwaitingPaymentControls({ orderId, defaultRef = '' }: { orderId: string; defaultRef?: string }) {
  const { run, pending, msg } = useRun()
  const [ref, setRef] = useState(defaultRef)
  return (
    <div className="flex flex-col gap-1">
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); run(() => confirmPayment(orderId, ref), 'Marked paid.') }}>
        <input value={ref} onChange={(e) => setRef(e.target.value)} required maxLength={100} placeholder="Payment reference" aria-label="Payment reference" className={`${field} w-40`} />
        <Button disabled={pending}>Mark paid</Button>
      </form>
      <Button variant="outline" disabled={pending} onClick={() => run(() => cancelOrder(orderId))}>Cancel order</Button>
      {msg}
    </div>
  )
}
