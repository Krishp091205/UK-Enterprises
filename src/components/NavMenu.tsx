'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'

const GROUPS = [
  { label: 'Stones', links: [
    { href: '/catalogue', text: 'All stones' },
    { href: '/catalogue?category=diamond', text: 'Diamonds' },
    { href: '/catalogue?category=gem', text: 'Gems' },
    { href: '/catalogue?category=pearl', text: 'Pearls' },
    { href: '/catalogue?category=artificial', text: 'Artificial stones' },
  ] },
  { label: 'How it works', links: [
    { href: '/#how', text: 'Check, reserve, buy' },
    { href: '/#checks', text: 'The factory check' },
    { href: '/#stone-page', text: 'Reading a stone page' },
    { href: '/#faq', text: 'Questions' },
  ] },
  { label: 'Join', links: [
    { href: '/#ways-in', text: 'Ways in' },
    { href: '/apply', text: 'Apply as collector' },
    { href: '/signup', text: 'Buy or sell' },
  ] },
]

const Chevron = () => (
  <svg viewBox="0 0 10 6" className="h-1.5 w-2.5" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden><path d="m1 1 4 4 4-4" /></svg>
)

/** Dropdown links on wide screens, one menu button on narrow ones. */
export function NavMenu({ signedIn }: { signedIn: boolean }) {
  const [open, setOpen] = useState<string | null>(null)
  const root = useRef<HTMLElement>(null)

  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(null) }
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      root.current?.querySelector<HTMLElement>('[aria-expanded="true"]')?.focus()
      setOpen(null)
    }
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc) }
  }, [open])

  const close = () => setOpen(null)
  return (
    <nav ref={root} aria-label="Main" className="max-lg:order-last">
      <ul className="flex gap-1 max-lg:hidden">
        {GROUPS.map((g) => (
          <li key={g.label} className="relative">
            <button
              type="button" aria-expanded={open === g.label} onClick={() => setOpen(open === g.label ? null : g.label)}
              className="flex items-center gap-1.5 rounded-sm px-3 py-2 text-sm font-medium text-ink/75 hover:text-ink"
            >
              {g.label}<Chevron />
            </button>
            {open === g.label && (
              <ul className="absolute left-0 top-full mt-1 w-56 rounded-md border border-ink/15 bg-white p-1.5">
                {g.links.map((l) => (
                  <li key={l.href}><Link href={l.href} onClick={close} className="block rounded-sm px-3 py-2 text-sm hover:bg-ink/5">{l.text}</Link></li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>

      <button
        type="button" aria-expanded={open === 'all'} aria-label="Menu" onClick={() => setOpen(open === 'all' ? null : 'all')}
        className="-mr-2 flex h-11 w-11 items-center justify-center lg:hidden"
      >
        <svg viewBox="0 0 20 14" className="w-5" stroke="currentColor" strokeWidth="1.75" aria-hidden>
          {open === 'all' ? <path d="M4 1l12 12M16 1 4 13" /> : <path d="M0 2h20M0 12h20" />}
        </svg>
      </button>
      {open === 'all' && (
        <div className="absolute inset-x-0 top-full max-h-[calc(100dvh-3.5rem)] overflow-y-auto border-t border-ink/10 bg-white px-5 pb-6 pt-2 lg:hidden">
          {GROUPS.map((g) => (
            <div key={g.label} className="border-b border-ink/10 py-3">
              <p className="text-sm font-semibold text-gold-deep">{g.label}</p>
              <ul className="mt-1 grid grid-cols-2 gap-x-4">
                {g.links.map((l) => (
                  <li key={l.href}><Link href={l.href} onClick={close} className="block py-2.5 text-[15px] font-medium">{l.text}</Link></li>
                ))}
              </ul>
            </div>
          ))}
          {!signedIn && <Link href="/signup" onClick={close} className="block pt-4 text-[15px] font-medium">Register</Link>}
        </div>
      )}
    </nav>
  )
}
