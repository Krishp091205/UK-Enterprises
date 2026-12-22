import type { ReactNode } from 'react'
import { Gem } from '@/components/Gem'

const NOTES = [
  ['Factory check', 'Shown only on stones we have inspected.'],
  ['Photos', 'Every picture the seller added.'],
  ['Price', 'Rupees, or on request.'],
  ['Seller label', 'Tells you the kind of seller, never a name.'],
  ['Grading', 'Carat, clarity, colour and cut.'],
  ['Certificate', 'Opens once your account is approved.'],
  ['Enquire or reserve', 'Ask first, or hold it for 24 hours.'],
]

/** A row in the mock-up with a numbered marker; on wide screens a line runs out to its note. */
function Mark({ n, side, className = '', children }: { n: number; side: 'l' | 'r'; className?: string; children: ReactNode }) {
  const [title, body] = NOTES[n - 1]
  const left = side === 'l'
  return (
    <div className={`relative ${className}`}>
      {children}
      <span aria-hidden className={`absolute top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full bg-gold font-mono text-[11px] font-semibold text-ink ${left ? '-left-3 xl:-left-9' : '-right-3 xl:-right-9'}`}>{n}</span>
      <div aria-hidden className={`absolute top-1/2 hidden w-52 -translate-y-1/2 items-center gap-3 xl:flex ${left ? 'right-[calc(100%+2.25rem)] flex-row-reverse text-right' : 'left-[calc(100%+2.25rem)]'}`}>
        <span className="h-px w-8 shrink-0 bg-gold/60" />
        <span><span className="block text-[13px] font-semibold text-ivory">{title}</span><span className="block text-xs leading-snug text-stone">{body}</span></span>
      </div>
    </div>
  )
}

export function StoneWalkthrough() {
  return (
    <div>
      <div className="mx-auto max-w-[45rem] rounded-md border border-line bg-vault">
        <div className="flex items-center justify-between border-b border-line px-5 py-3 label-mono"><span>Catalogue / Stone</span><span>Sample stone</span></div>
        <div className="grid gap-8 px-7 py-8 sm:grid-cols-2 sm:gap-10 sm:px-9">
          <div className="flex flex-col gap-3">
            <Mark n={2} side="l" className="flex flex-1 items-center justify-center rounded-sm border border-line bg-ink p-8">
              <Gem hue="sapphire" shape="cushion" className="w-full max-w-60" title="Drawing of a cushion-cut blue sapphire" />
            </Mark>
            <Mark n={6} side="l" className="rounded-sm border border-line py-3 pl-6 pr-4 text-sm text-gold-bright">View certificate</Mark>
          </div>
          <div>
            <Mark n={1} side="r"><span className="inline-block rounded-[4px] border border-emerald px-2 py-1 text-xs font-semibold text-emerald">Factory verified</span></Mark>
            <p className="mt-4 text-2xl font-semibold leading-tight tracking-tight">Cornflower-blue sapphire</p>
            <Mark n={3} side="r" className="mt-3"><p className="text-2xl text-gold-bright">₹3,10,000</p></Mark>
            <Mark n={4} side="r" className="mt-4 py-1"><p className="text-sm text-stone">Sold by Verified seller</p></Mark>
            <Mark n={5} side="r" className="mt-5">
              <dl className="border-t border-line text-sm">
                {[['Nature', 'Natural'], ['Carat', '5.1'], ['Clarity', 'VS1'], ['Cut', 'Cushion']].map(([k, v]) => (
                  <div key={k} className="flex justify-between border-b border-line py-2 pr-4"><dt className="text-stone">{k}</dt><dd>{v}</dd></div>
                ))}
              </dl>
            </Mark>
            <Mark n={7} side="r" className="mt-6">
              <p aria-hidden className="flex gap-2 pr-4 text-center text-sm font-semibold"><span className="flex-1 rounded-sm border border-line py-2.5">Enquire</span><span className="flex-1 rounded-sm bg-gold py-2.5 text-ink">Reserve</span></p>
            </Mark>
          </div>
        </div>
      </div>
      <ol className="mx-auto mt-8 grid max-w-[45rem] gap-x-10 gap-y-4 sm:grid-cols-2 xl:sr-only">
        {NOTES.map(([t, b], i) => (
          <li key={t} className="flex gap-3 text-sm"><span aria-hidden className="font-mono text-gold">{i + 1}</span><span><span className="font-semibold">{t}</span><span className="block text-stone">{b}</span></span></li>
        ))}
      </ol>
    </div>
  )
}
