import Link from 'next/link'
import { buttonClass } from '@/components/ui/Button'

export const metadata = { title: 'Not found' }

// Replaces Next's default 404, which forces a white page over the site's dark theme.
export default function NotFound() {
  return (
    <div className="mx-auto w-full max-w-2xl px-6 py-24 text-center">
      <h1 className="font-display text-4xl font-semibold">This page could not be found</h1>
      <p className="mt-3 text-stone">The stone or page may have been removed, or the link is wrong.</p>
      <Link href="/catalogue" className={`${buttonClass('outline')} mt-8`}>Back to the catalogue</Link>
    </div>
  )
}
