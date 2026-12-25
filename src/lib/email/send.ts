import 'server-only'
import type { Email } from './alertTemplates'

/**
 * Email alerts are OFF until an email service is chosen. One setting, EMAIL_PROVIDER:
 * - unset or "off": nothing is sent (the default, also in production).
 * - "log": nothing is sent; each email's recipient and subject are written to the server log (for testing).
 * - "resend": sent through Resend (resend.com), with RESEND_API_KEY and EMAIL_FROM, e.g. "UK Enterprises <alerts@your-domain>".
 * - "zeptomail": sent through Zoho ZeptoMail, with ZEPTOMAIL_TOKEN (the Send Mail token of a Mail Agent) and EMAIL_FROM.
 *   ZEPTOMAIL_HOST is the API host the ZeptoMail account shows (default api.zeptomail.com); only api.zeptomail.* hosts are used.
 * Another service needs only another branch in deliver().
 */
export type Provider = 'off' | 'log' | 'resend' | 'zeptomail'

export function emailProvider(): Provider {
  const p = (process.env.EMAIL_PROVIDER ?? '').trim().toLowerCase()
  return p === 'log' || p === 'resend' || p === 'zeptomail' ? p : 'off'
}

/** "UK Enterprises <alerts@x.in>" or "alerts@x.in" -> { address, name? }. */
export function parseFrom(from: string): { address: string; name?: string } {
  const m = from.trim().match(/^(.*?)\s*<([^<>\s]+@[^<>\s]+)>$/)
  if (m) {
    const name = m[1].trim().replace(/^"(.*)"$/, '$1')
    return name ? { address: m[2], name } : { address: m[2] }
  }
  return { address: from.trim() }
}

const ZEPTO_HOST = /^api\.zeptomail\.[a-z]{2,3}(\.[a-z]{2})?$/

/** The ZeptoMail send URL, or null when ZEPTOMAIL_HOST is not an api.zeptomail.* host (the token must never go elsewhere). */
export function zeptoUrl(): string | null {
  const host = (process.env.ZEPTOMAIL_HOST || 'api.zeptomail.com').trim().toLowerCase()
  return ZEPTO_HOST.test(host) ? `https://${host}/v1.1/email` : null
}

export const emailOn = () => emailProvider() !== 'off'

async function deliver(to: string, email: Email): Promise<void> {
  const provider = emailProvider()
  if (provider === 'log') {
    console.info(`[email] to=${to} subject=${JSON.stringify(email.subject)}`)
    return
  }
  if (provider === 'resend') {
    const key = process.env.RESEND_API_KEY
    const from = process.env.EMAIL_FROM
    if (!key || !from) throw new Error('RESEND_API_KEY and EMAIL_FROM must be set')
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: [to], subject: email.subject, html: email.html, text: email.text }),
      signal: AbortSignal.timeout(10_000),
    })
    if (!res.ok) throw new Error(`email service answered ${res.status}`)
    return
  }
  if (provider === 'zeptomail') {
    // The account page may show the token with its "Zoho-enczapikey" prefix; either form works here.
    const token = (process.env.ZEPTOMAIL_TOKEN ?? '').trim().replace(/^zoho-enczapikey\s+/i, '')
    const from = process.env.EMAIL_FROM
    const url = zeptoUrl()
    if (!token || !from) throw new Error('ZEPTOMAIL_TOKEN and EMAIL_FROM must be set')
    if (!url) throw new Error('ZEPTOMAIL_HOST must be an api.zeptomail host')
    const res = await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Zoho-enczapikey ${token}`, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        from: parseFrom(from),
        to: [{ email_address: { address: to } }],
        subject: email.subject,
        htmlbody: email.html,
        textbody: email.text,
      }),
      signal: AbortSignal.timeout(10_000),
    })
    if (!res.ok) throw new Error(`email service answered ${res.status}`)
  }
}

/** Sends one email. Never throws: an alert that fails must not undo or slow what the person just did. */
export async function sendEmail(to: string, email: Email): Promise<boolean> {
  if (!emailOn() || !to) return false
  try {
    await deliver(to, email)
    return true
  } catch (e) {
    // shortcut: a failed alert is logged and dropped, no retry queue; add one if alerts start going missing.
    console.error('sending email failed', e instanceof Error ? e.message : e)
    return false
  }
}
