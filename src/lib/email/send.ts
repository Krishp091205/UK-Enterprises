import 'server-only'
import type { Email } from './alertTemplates'

/**
 * Email alerts are OFF until an email service is chosen. One setting, EMAIL_PROVIDER:
 * - unset or "off": nothing is sent (the default, also in production).
 * - "log": nothing is sent; each email's recipient and subject are written to the server log (for testing).
 * - "resend": sent through Resend (resend.com), with RESEND_API_KEY and EMAIL_FROM, e.g. "UK Enterprises <alerts@your-domain>".
 * Another service needs only another branch in deliver().
 */
export type Provider = 'off' | 'log' | 'resend'

export function emailProvider(): Provider {
  const p = (process.env.EMAIL_PROVIDER ?? '').trim().toLowerCase()
  return p === 'log' || p === 'resend' ? p : 'off'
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
