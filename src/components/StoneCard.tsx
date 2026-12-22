import Link from 'next/link'
import { Gem } from '@/components/Gem'
import { formatINR } from '@/lib/format'
import type { StoneCard as Stone } from '@/lib/stoneData'

export const natureLabel: Record<string, string> = {
  natural: 'Natural',
  lab_grown: 'Lab-grown',
  artificial: 'Artificial',
}

export function Placeholder({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={`flex items-center justify-center bg-[radial-gradient(circle_at_50%_40%,var(--color-vault-2),var(--color-vault))] ${className}`}
    >
      <Gem hue="diamond" className="w-1/2 max-w-44 opacity-35" />
    </div>
  )
}

export function StoneCard({ stone, photoUrl }: { stone: Stone; photoUrl?: string }) {
  const reserved = stone.status === 'reserved'
  return (
    <li>
      <Link
        href={`/stone/${stone.id}`}
        className="group flex h-full flex-col overflow-hidden rounded-md border border-line bg-vault transition-colors hover:border-gold"
      >
        <div className="relative aspect-[4/5] overflow-hidden border-b border-line">
          {photoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photoUrl} alt={stone.title} className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" />
          ) : (
            <Placeholder className="h-full w-full" />
          )}
          <div className="absolute left-3 top-3 flex flex-col items-start gap-1.5">
            {stone.tier === 'collector' && (
              <span className="rounded-[4px] bg-gold px-2 py-1 text-xs font-semibold text-ink">Collector Reserve</span>
            )}
            {reserved && (
              <span className="rounded-[4px] border border-ruby bg-ink/80 px-2 py-1 text-xs font-semibold text-ruby">Reserved</span>
            )}
          </div>
        </div>
        <div className="flex flex-1 flex-col gap-3 p-5">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="font-display text-lg font-semibold leading-snug">{stone.title}</h2>
            <p className="shrink-0 font-mono text-base text-gold-bright">{stone.carat} <span className="text-xs text-stone">ct</span></p>
          </div>
          <p className="text-sm text-stone">
            {natureLabel[stone.nature] ?? stone.nature}
            {stone.clarity ? `, clarity ${stone.clarity}` : ''}
          </p>
          <div className="mt-auto flex items-end justify-between gap-3 border-t border-line pt-4">
            <div>
              <p className="text-lg font-semibold">{formatINR(stone.price_inr)}</p>
              <p className="text-xs text-stone">{stone.seller_label}</p>
            </div>
            <span className="text-xs text-emerald">Factory verified</span>
          </div>
        </div>
      </Link>
    </li>
  )
}
