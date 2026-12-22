// Every change made to the site before this redesign, in order, from the project's own history (merges left out).
// One letter per change: F foundations, C catalogue, A accounts, P buying and payments, S seller and admin, X security and testing.
const DAYS = [
  { day: '14 Dec', log: 'FFFXAAAACCSSPPSSFXX' },
  { day: '15 Dec', log: 'XFSFXFXFSFCCXPXASPPFCSCCPPCFSXAAPXSXXPAFSPFAXXPXXXXXACX' },
  { day: '16 Dec', log: 'PP' },
]
const AREAS = [
  { key: 'F', name: 'Foundations', color: 'bg-stone' },
  { key: 'C', name: 'Catalogue', color: 'bg-s-blue' },
  { key: 'A', name: 'Accounts', color: 'bg-s-purple' },
  { key: 'P', name: 'Buying and payments', color: 'bg-gold-bright' },
  { key: 'S', name: 'Seller and admin', color: 'bg-s-pink' },
  { key: 'X', name: 'Security and testing', color: 'bg-emerald' },
]
const ALL = DAYS.map((d) => d.log).join('')
export const TOTAL_CHANGES = ALL.length
const count = (k: string) => ALL.split(k).length - 1

export function BuildChart() {
  const edges = DAYS.map((_, i) => DAYS.slice(0, i).reduce((n, d) => n + d.log.length, 0))
  const cols = { gridTemplateColumns: `repeat(${TOTAL_CHANGES}, minmax(0, 1fr))` }
  return (
    <figure className="overflow-hidden rounded-md border border-line bg-vault">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-line px-4 py-4 sm:px-6">
        <span className="font-semibold">How the site was built</span>
        <span className="label-mono">One bar is one change, oldest first</span>
      </figcaption>
      <div className="px-4 py-6 sm:px-6">
        <div className="space-y-3 sm:space-y-2">
          {AREAS.map((a) => (
            <div key={a.key} className="sm:grid sm:grid-cols-[11rem_1fr_2rem] sm:items-center sm:gap-4">
              <p className="flex justify-between text-[13px] max-sm:mb-1.5"><span className="flex items-center gap-2"><span className={`h-2 w-2 rounded-[2px] ${a.color}`} />{a.name}</span><span className="font-mono text-xs text-stone sm:hidden">{count(a.key)}</span></p>
              <div aria-hidden className="relative grid h-6 rounded-[3px] bg-ink sm:h-8" style={cols}>
                {[...ALL].map((k, i) => (k === a.key ? <span key={i} className={`mx-[0.5px] rounded-[1.5px] sm:mx-px ${a.color}`} style={{ gridColumn: i + 1, gridRow: 1 }} /> : null))}
                {edges.slice(1).map((e) => <span key={e} className="absolute inset-y-0 w-px bg-ivory/25" style={{ left: `${(e / TOTAL_CHANGES) * 100}%` }} />)}
              </div>
              <p className="text-right font-mono text-xs text-stone max-sm:hidden">{count(a.key)}</p>
            </div>
          ))}
        </div>
        <div className="mt-3 sm:pl-[12rem] sm:pr-12">
          <div aria-hidden className="relative h-5 font-mono text-[11px] text-stone">
            {DAYS.map((d, i) => <span key={d.day} className={i === 2 ? 'absolute right-0' : 'absolute'} style={i === 2 ? undefined : { left: `${(edges[i] / TOTAL_CHANGES) * 100}%` }}>{d.day}</span>)}
          </div>
        </div>
      </div>
      <dl className="grid grid-cols-2 border-t border-line sm:grid-cols-4">
        {[[TOTAL_CHANGES, 'changes'], [DAYS.length, 'days'], [count('X'), 'for security and testing'], [65, 'automatic tests passing']].map(([n, t], i) => (
          <div key={t} className={`px-4 py-5 sm:px-6 ${i % 2 ? 'border-l border-line' : 'sm:not-first:border-l sm:border-line'} ${i > 1 ? 'max-sm:border-t max-sm:border-line' : ''}`}>
            <dd className="font-mono text-2xl text-gold-bright">{n}</dd>
            <dt className="mt-1 text-[13px] text-stone">{t}</dt>
          </div>
        ))}
      </dl>
    </figure>
  )
}
