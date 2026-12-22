const map: Record<string, { label: string; cls: string }> = {
  pending_check: { label: 'Factory check pending', cls: 'border-gold/60 text-gold-bright' },
  verified: { label: 'Verified', cls: 'border-emerald text-emerald' },
  rejected: { label: 'Rejected', cls: 'border-ruby text-ruby' },
  reserved: { label: 'Reserved', cls: 'border-line text-ivory' },
  sold: { label: 'Sold', cls: 'border-line text-stone' },
}

export function StatusBadge({ status }: { status: string }) {
  const m = map[status] ?? { label: status, cls: 'border-line text-stone' }
  return <span className={`inline-block rounded-[4px] border px-2 py-0.5 text-xs font-semibold ${m.cls}`}>{m.label}</span>
}
