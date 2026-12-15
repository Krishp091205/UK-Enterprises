import Link from 'next/link'
import { buttonClass } from '@/components/ui/Button'

/** Page number from a ?page= value: 1 to 1000, 1 when missing or bad. */
export const pageNumber = (raw: unknown) => Math.min(1000, Math.max(1, Math.floor(Number(raw)) || 1))

/** Previous/Next links; renders nothing when everything fits on one page. */
export function Pager({ page, size, total, label, href }: {
  page: number; size: number; total: number; label: string; href: (n: number) => string
}) {
  if (page <= 1 && page * size >= total) return null
  const last = Math.max(1, Math.ceil(total / size))
  // Past the end (an old link, or rows removed since): the count is unknown, so offer the start.
  if (page > last) return (
    <nav aria-label={label} className="mt-10 text-sm">
      <Link href={href(1)} className={buttonClass('outline')}>Back to page 1</Link>
    </nav>
  )
  return (
    <nav aria-label={label} className="mt-10 flex items-center justify-between gap-4 text-sm">
      {page > 1 ? <Link href={href(page - 1)} className={buttonClass('outline')}>Previous</Link> : <span />}
      <span className="text-stone">Page {page} of {last}</span>
      {page * size < total ? <Link href={href(page + 1)} className={buttonClass('outline')}>Next</Link> : <span />}
    </nav>
  )
}
