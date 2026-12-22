import Link from 'next/link'

const COLUMNS = [
  { title: 'Stones', links: [
    ['/catalogue', 'All stones'], ['/catalogue?category=diamond', 'Diamonds'], ['/catalogue?category=gem', 'Gems'],
    ['/catalogue?category=pearl', 'Pearls'], ['/catalogue?category=artificial', 'Artificial stones'],
  ] },
  { title: 'Explore', links: [
    ['/#how', 'How it works'], ['/#checks', 'The factory check'], ['/#stone-page', 'Reading a stone page'], ['/#faq', 'Questions'],
  ] },
  { title: 'Account', links: [
    ['/login', 'Login'], ['/signup', 'Register'], ['/apply', 'Apply as collector'],
  ] },
]

export function Footer() {
  return (
    <footer className="mt-auto border-t border-line">
      <div className="mx-auto grid max-w-6xl grid-cols-2 gap-x-6 gap-y-10 px-5 py-14 sm:px-6 md:grid-cols-[1.8fr_1fr_1fr_1fr]">
        <div className="max-md:col-span-2">
          <p className="font-wordmark text-2xl font-semibold tracking-wide">UK <span className="text-gold">Enterprises</span></p>
          <p className="mt-3 max-w-xs text-sm leading-relaxed text-stone">
            A private marketplace for diamonds, gems, pearls and artificial stones. Checked at our factory before they are listed.
          </p>
        </div>
        {COLUMNS.map((c) => (
          <nav key={c.title} aria-label={c.title}>
            <p className="text-sm font-semibold">{c.title}</p>
            <ul className="mt-3">
              {c.links.map(([href, text]) => (
                <li key={href}><Link href={href} className="block py-1.5 text-sm text-stone transition-colors hover:text-gold-bright">{text}</Link></li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="border-t border-line">
        <p className="mx-auto flex max-w-6xl flex-wrap justify-between gap-x-8 gap-y-2 px-5 py-6 text-xs text-stone sm:px-6">
          <span>© UK Enterprises</span>
          <span>All prices are in Indian rupees. Buyers and sellers deal only with UK Enterprises.</span>
        </p>
      </div>
    </footer>
  )
}
