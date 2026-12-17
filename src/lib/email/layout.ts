// One look for every email the site sends: the site's dark showroom colours, built the way Gmail shows mail.
// Gmail drops <style> blocks in some views and never loads web fonts, so everything is tables with inline styles,
// serif headings fall back to Georgia, and the button is a table cell, not CSS.

export const C = {
  page: '#0e0c09',
  card: '#16130e',
  panel: '#1f1b14',
  line: '#2e2819',
  ivory: '#f2ecdd',
  stone: '#a69d89',
  gold: '#c9a24b',
  goldBright: '#e4c274',
} as const

const SERIF = "Georgia,'Times New Roman',serif"
const SANS = "'Helvetica Neue',Helvetica,Arial,sans-serif"
const MONO = "'SFMono-Regular',Menlo,Consolas,'Courier New',monospace"

/** Escape text from the database before it goes into HTML. Template placeholders ({{ .Email }}) are passed through as `raw`. */
export function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
}

/** Text that is already safe HTML: a template placeholder or markup built here. */
export type Raw = { raw: string }
export const raw = (s: string): Raw => ({ raw: s })
const h = (v: string | Raw) => (typeof v === 'string' ? esc(v) : v.raw)

export function paragraph(text: string | Raw): string {
  return `<p style="margin:0 0 16px;font-family:${SANS};font-size:15px;line-height:24px;color:${C.ivory};">${h(text)}</p>`
}

export function small(text: string | Raw): string {
  return `<p style="margin:0 0 12px;font-family:${SANS};font-size:13px;line-height:20px;color:${C.stone};">${h(text)}</p>`
}

/** A quoted message (an enquiry or a reply), with a gold rule on the left. */
export function quote(text: string): string {
  const body = esc(text).replace(/\r?\n/g, '<br>')
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px;">
<tr><td style="border-left:3px solid ${C.gold};background:${C.panel};padding:14px 18px;font-family:${SERIF};font-style:italic;font-size:16px;line-height:25px;color:${C.ivory};">${body}</td></tr>
</table>`
}

/** Label / value rows, e.g. stone details. */
export function details(rows: [string, string | Raw][]): string {
  const tr = rows.map(([k, v], i) => `<tr>
<td style="padding:10px 0;${i ? `border-top:1px solid ${C.line};` : ''}font-family:${SANS};font-size:12px;letter-spacing:1.5px;text-transform:uppercase;color:${C.stone};width:38%;">${esc(k)}</td>
<td style="padding:10px 0;${i ? `border-top:1px solid ${C.line};` : ''}font-family:${SANS};font-size:15px;color:${C.ivory};" align="right">${h(v)}</td>
</tr>`).join('')
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px;">${tr}</table>`
}

/**
 * The sign-in box: the account's username (its email address) and, when there is one, a one-time login code.
 * `codeLink` is where the code is typed in.
 */
export function signInBox(o: { username: string | Raw; code?: string | Raw; codeLink?: string | Raw; codeNote?: string }): string {
  // Gmail turns addresses into blue links; a span with the colour set keeps the username in the design.
  const user = `<span style="color:${C.ivory};text-decoration:none;">${h(o.username)}</span>`
  const code = o.code === undefined ? '' : `<tr><td style="padding:18px 22px 6px;font-family:${SANS};font-size:11px;letter-spacing:2px;text-transform:uppercase;color:${C.stone};">Your login code</td></tr>
<tr><td style="padding:0 22px 6px;font-family:${MONO};font-size:30px;line-height:38px;letter-spacing:8px;font-weight:bold;color:${C.goldBright};">${h(o.code)}</td></tr>
<tr><td style="padding:0 22px 18px;font-family:${SANS};font-size:12px;line-height:18px;color:${C.stone};">${esc(o.codeNote ?? 'Works once, for one hour.')}${o.codeLink ? ` Enter it at <a href="${h(o.codeLink)}" style="color:${C.gold};text-decoration:underline;">Log in with a code</a>.` : ''}</td></tr>`
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.panel}" style="margin:0 0 24px;background:${C.panel};border:1px solid ${C.line};border-radius:6px;">
<tr><td style="padding:18px 22px 6px;font-family:${SANS};font-size:11px;letter-spacing:2px;text-transform:uppercase;color:${C.stone};">Your username</td></tr>
<tr><td style="padding:0 22px ${o.code === undefined ? 18 : 4}px;font-family:${SANS};font-size:17px;font-weight:bold;color:${C.ivory};">${user}</td></tr>
${o.code === undefined ? '' : `<tr><td style="padding:0 22px;"><div style="border-top:1px solid ${C.line};font-size:0;line-height:0;">&nbsp;</div></td></tr>`}
${code}
</table>`
}

/** A gold button that works in Gmail and Outlook: a table cell with a background colour, the link filling it. */
export function button(label: string, href: string | Raw): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 24px;">
<tr><td bgcolor="${C.gold}" style="border-radius:4px;background:${C.gold};">
<a href="${h(href)}" target="_blank" style="display:inline-block;padding:14px 30px;font-family:${SANS};font-size:15px;font-weight:bold;letter-spacing:0.5px;color:${C.page};text-decoration:none;border-radius:4px;">${esc(label)}</a>
</td></tr></table>`
}

export type Layout = {
  /** Shown after the subject in the Gmail inbox list. */
  preheader: string
  /** Small gold label above the heading, e.g. "New enquiry". */
  eyebrow: string
  heading: string
  /** Inner HTML built with the helpers above. */
  body: string
  /** Why this person got the email. */
  footer: string
  siteUrl: string | Raw
}

/** The whole email document. */
export function layout(o: Layout): string {
  // Padding after the preheader stops Gmail filling the preview with the first lines of the body.
  const pad = '&#847;&zwnj;&nbsp;'.repeat(60)
  return `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="dark light">
<meta name="supported-color-schemes" content="dark light">
<title>${esc(o.heading)}</title>
</head>
<body style="margin:0;padding:0;background:${C.page};-webkit-text-size-adjust:100%;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${C.page};">${esc(o.preheader)}${pad}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.page}" style="background:${C.page};">
<tr><td align="center" style="padding:32px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;">
<tr><td align="center" style="padding:0 0 22px;">
<a href="${h(o.siteUrl)}" target="_blank" style="text-decoration:none;font-family:${SERIF};font-size:22px;letter-spacing:6px;color:${C.goldBright};">&#9670;&nbsp;UK&nbsp;ENTERPRISES&nbsp;&#9670;</a>
<div style="padding-top:6px;font-family:${SANS};font-size:10px;letter-spacing:4px;text-transform:uppercase;color:${C.stone};">Diamonds &middot; Gems &middot; Pearls</div>
</td></tr>
<tr><td bgcolor="${C.card}" style="background:${C.card};border:1px solid ${C.line};border-top:3px solid ${C.gold};border-radius:6px;padding:36px 32px 12px;">
<div style="font-family:${SANS};font-size:11px;letter-spacing:3px;text-transform:uppercase;color:${C.gold};padding-bottom:10px;">${esc(o.eyebrow)}</div>
<h1 style="margin:0 0 20px;font-family:${SERIF};font-size:28px;line-height:34px;font-weight:normal;color:${C.ivory};">${esc(o.heading)}</h1>
${o.body}
</td></tr>
<tr><td align="center" style="padding:24px 24px 0;font-family:${SANS};font-size:12px;line-height:19px;color:${C.stone};">
${esc(o.footer)}<br>
<a href="${h(o.siteUrl)}" target="_blank" style="color:${C.gold};text-decoration:none;">UK Enterprises</a> &middot; Never share your login code. Our team will never ask for it.
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>
`
}
