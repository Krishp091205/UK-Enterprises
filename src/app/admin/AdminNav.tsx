'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

const TABS = [
  { href: '/admin/collectors', label: 'Collectors' },
  { href: '/admin/users', label: 'Users' },
  { href: '/admin/checks', label: 'Stone checks' },
  { href: '/admin/enquiries', label: 'Enquiries' },
  { href: '/admin/payments', label: 'Payments' },
]

export function AdminNav() {
  const path = usePathname()
  return (
    <nav aria-label="Admin sections" className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-6">
      {TABS.map((t) => {
        const on = path === t.href || path.startsWith(t.href + '/')
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={on ? 'page' : undefined}
            className={`whitespace-nowrap border-b-2 px-4 py-3 text-sm transition-colors ${
              on ? 'border-gold text-gold-bright' : 'border-transparent text-stone hover:text-ivory'
            }`}
          >
            {t.label}
          </Link>
        )
      })}
    </nav>
  )
}
