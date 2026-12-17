// Alert emails the site sends itself. Each one carries the reader's username and, when one could be made,
// a one-time login code, so they can open the site from the email straight into their account.
import { formatINR } from '@/lib/format'
import { button, details, layout, paragraph, quote, signInBox, small } from './layout'

export type Email = { subject: string; html: string; text: string }

/** Who the email goes to and how they get back in. */
export type Reader = { email: string; name?: string | null; code?: string | null }
export type Stone = { title: string; carat?: number | null; priceInr?: number | null }

type Parts = {
  siteUrl: string
  reader: Reader
  subject: string
  preheader: string
  eyebrow: string
  heading: string
  lines: string[]
  quoteText?: string
  stone?: Stone
  extra?: [string, string][]
  action: { label: string; path: string }
  footer: string
}

function hello(r: Reader) {
  const first = r.name?.trim().split(/\s+/)[0]
  return first ? `Hello ${first},` : 'Hello,'
}

function stoneRows(s: Stone, extra: [string, string][] = []): [string, string][] {
  const rows: [string, string][] = [['Stone', s.title]]
  if (s.carat) rows.push(['Carat', `${s.carat} ct`])
  if (s.priceInr != null) rows.push(['Price', formatINR(s.priceInr)])
  return [...rows, ...extra]
}

function build(p: Parts): Email {
  const url = (path: string) => `${p.siteUrl}${path}`
  const codeLink = url('/login/code?kind=email')
  const rows = p.stone ? stoneRows(p.stone, p.extra) : (p.extra ?? [])
  const html = layout({
    preheader: p.preheader,
    eyebrow: p.eyebrow,
    heading: p.heading,
    body: [
      paragraph(hello(p.reader)),
      ...p.lines.map((l) => paragraph(l)),
      p.quoteText ? quote(p.quoteText) : '',
      rows.length ? details(rows) : '',
      button(p.action.label, url(p.action.path)),
      signInBox({ username: p.reader.email, code: p.reader.code ?? undefined, codeLink }),
      small(p.reader.code ? 'Not signed in? Log in with your username and password, or use the code above.' : 'Not signed in? Log in with your username and password, or ask for a login code on the site.'),
    ].join('\n'),
    footer: p.footer,
    siteUrl: p.siteUrl,
  })
  const text = [
    hello(p.reader), '',
    ...p.lines, '',
    ...(p.quoteText ? [`"${p.quoteText}"`, ''] : []),
    ...rows.map(([k, v]) => `${k}: ${v}`),
    '',
    `${p.action.label}: ${url(p.action.path)}`,
    '',
    `Your username: ${p.reader.email}`,
    ...(p.reader.code ? [`Your login code: ${p.reader.code} (works once, for one hour; enter it at ${codeLink})`] : []),
    '',
    p.footer,
    'UK Enterprises. Never share your login code. Our team will never ask for it.',
  ].join('\n')
  return { subject: p.subject, html, text }
}

type Kind = 'enquiry' | 'reservation'
const what = (k: Kind) => (k === 'reservation' ? 'reservation' : 'enquiry')

/** To admins: a buyer asked about or reserved a stone. */
export function adminNewEnquiry(o: { siteUrl: string; reader: Reader; kind: Kind; stone: Stone; buyerName: string; buyerEmail: string; message: string }): Email {
  const res = o.kind === 'reservation'
  return build({
    siteUrl: o.siteUrl, reader: o.reader,
    subject: res ? `Reserved: ${o.stone.title}` : `New enquiry: ${o.stone.title}`,
    preheader: `${o.buyerName} ${res ? 'reserved' : 'asked about'} ${o.stone.title}.`,
    eyebrow: res ? 'New reservation' : 'New enquiry',
    heading: res ? 'A stone was just reserved' : 'A buyer has a question',
    lines: [res
      ? `${o.buyerName} reserved this stone. It is held for them until it is sold, released, or the hold runs out.`
      : `${o.buyerName} sent an enquiry about this stone. Reply from the enquiries page and they will see it in their account.`],
    quoteText: res ? undefined : o.message,
    stone: o.stone,
    extra: [['Buyer', `${o.buyerName} (${o.buyerEmail})`]],
    action: { label: res ? 'Open reservations' : 'Reply to the enquiry', path: '/admin/enquiries' },
    footer: `You got this because you are an admin at UK Enterprises and a new ${what(o.kind)} came in.`,
  })
}

/** To the seller: someone is interested in their stone. Buyer details stay with the team. */
export function sellerNewEnquiry(o: { siteUrl: string; reader: Reader; kind: Kind; stone: Stone }): Email {
  const res = o.kind === 'reservation'
  return build({
    siteUrl: o.siteUrl, reader: o.reader,
    subject: res ? `Your stone was reserved: ${o.stone.title}` : `A buyer asked about ${o.stone.title}`,
    preheader: res ? 'A buyer is holding your stone.' : 'There is interest in one of your listings.',
    eyebrow: res ? 'Your stone was reserved' : 'Interest in your stone',
    heading: res ? 'A buyer is holding your stone' : 'A buyer asked about your stone',
    lines: [res
      ? 'A buyer reserved this listing. Our team will handle the sale and let you know about payment.'
      : 'A buyer sent an enquiry about this listing. Our team replies to buyers, and will contact you if anything is needed.'],
    stone: o.stone,
    action: { label: 'See my listings', path: '/seller' },
    footer: `You got this because you sell this stone on UK Enterprises.`,
  })
}

/** To the buyer: the team replied to their enquiry. */
export function buyerReply(o: { siteUrl: string; reader: Reader; stone: Stone; reply: string }): Email {
  return build({
    siteUrl: o.siteUrl, reader: o.reader,
    subject: `Reply about ${o.stone.title}`,
    preheader: `Our team replied: ${o.reply.slice(0, 80)}`,
    eyebrow: 'Reply to your enquiry',
    heading: 'We have answered your enquiry',
    lines: ['Our team replied about the stone you asked after.'],
    quoteText: o.reply,
    stone: o.stone,
    action: { label: 'Open my account', path: '/buyer' },
    footer: 'You got this because you sent an enquiry at UK Enterprises.',
  })
}

/** To the buyer: their reservation is in, and until when it holds. */
export function buyerReserved(o: { siteUrl: string; reader: Reader; stone: Stone; heldUntil: string; hours: number }): Email {
  return build({
    siteUrl: o.siteUrl, reader: o.reader,
    subject: `Reserved for you: ${o.stone.title}`,
    preheader: `Held for you until ${o.heldUntil}.`,
    eyebrow: 'Reservation confirmed',
    heading: 'This stone is held for you',
    lines: [`No one else can reserve this stone for the next ${o.hours} hours. Our team will be in touch about the sale.`],
    stone: o.stone,
    extra: [['Held until', `${o.heldUntil} (India time)`]],
    action: { label: 'See my reservations', path: '/buyer' },
    footer: 'You got this because you reserved a stone at UK Enterprises.',
  })
}

/** To the buyer: their reservation ended. */
export function buyerReleased(o: { siteUrl: string; reader: Reader; stone: Stone }): Email {
  return build({
    siteUrl: o.siteUrl, reader: o.reader,
    subject: `Reservation ended: ${o.stone.title}`,
    preheader: 'This stone is no longer held for you.',
    eyebrow: 'Reservation ended',
    heading: 'Your hold has ended',
    lines: ['Our team released your reservation on this stone, so it is back on sale. If you still want it, you can reserve it again while it is available.'],
    stone: o.stone,
    action: { label: 'Browse the catalogue', path: '/catalogue' },
    footer: 'You got this because you had reserved this stone at UK Enterprises.',
  })
}

/** To admins: a new collector application to review. */
export function adminNewApplication(o: { siteUrl: string; reader: Reader; applicant: { full_name: string; email: string; business_name: string; city: string } }): Email {
  return build({
    siteUrl: o.siteUrl, reader: o.reader,
    subject: `New collector application: ${o.applicant.full_name}`,
    preheader: `${o.applicant.full_name} from ${o.applicant.city} applied for Collector Reserve.`,
    eyebrow: 'New application',
    heading: 'Someone applied to Collector Reserve',
    lines: ['A new application is waiting for review.'],
    extra: [
      ['Name', o.applicant.full_name],
      ['Email', o.applicant.email],
      ['Business', o.applicant.business_name || '-'],
      ['City', o.applicant.city],
    ],
    action: { label: 'Review applications', path: '/admin/collectors' },
    footer: 'You got this because you are an admin at UK Enterprises.',
  })
}
