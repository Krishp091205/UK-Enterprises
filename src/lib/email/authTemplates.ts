// The sign-in emails Supabase Auth sends (invites, confirmations, login codes, password resets), in the site's design.
// Supabase fills the {{ .X }} placeholders itself. `npm run email:templates` writes these to supabase/templates/*.html;
// supabase/config.jsonc points the local setup at them, and the live project takes them pasted into
// Supabase > Authentication > Email Templates (or `supabase config push`).
import { button, layout, paragraph, raw, signInBox, small } from './layout'

const SITE = raw('{{ .SiteURL }}')
const EMAIL = raw('{{ .Email }}')
const CODE = raw('{{ .Token }}')
const LINK = raw('{{ .ConfirmationURL }}')
const codeLink = (kind: string) => raw(`{{ .SiteURL }}/login/code?kind=${kind}`)

export type AuthTemplate = { subject: string; html: string }

export const AUTH_TEMPLATES: Record<'invite' | 'confirmation' | 'magic_link' | 'recovery' | 'email_change' | 'reauthentication', AuthTemplate> = {
  invite: {
    subject: 'You are invited to UK Enterprises',
    html: layout({
      preheader: 'Your username and a one-time code to finish setting up your account.',
      eyebrow: 'Invitation',
      heading: 'Welcome to the private room',
      body: [
        paragraph('Your account at UK Enterprises is ready. Log in once with the code below, then choose a password.'),
        signInBox({ username: EMAIL, code: CODE, codeLink: codeLink('invite'), codeNote: 'Works once.' }),
        button('Accept the invitation', LINK),
        small('Not expecting this? You can ignore this email and nothing will happen.'),
      ].join('\n'),
      footer: 'You got this because our team invited this address to UK Enterprises.',
      siteUrl: SITE,
    }),
  },
  confirmation: {
    subject: 'Confirm your UK Enterprises account',
    html: layout({
      preheader: 'One step left: confirm your email with this code or the button.',
      eyebrow: 'Confirm your email',
      heading: 'One step left',
      body: [
        paragraph('Thanks for joining UK Enterprises. Confirm this is your email address and your account is ready.'),
        signInBox({ username: EMAIL, code: CODE, codeLink: codeLink('signup') }),
        button('Confirm my email', LINK),
        small('Did not sign up? Ignore this email and the account will not be activated.'),
      ].join('\n'),
      footer: 'You got this because this address was used to sign up at UK Enterprises.',
      siteUrl: SITE,
    }),
  },
  magic_link: {
    subject: 'Your UK Enterprises login code',
    html: layout({
      preheader: 'Your one-time login code is inside. It works once, for one hour.',
      eyebrow: 'Log in',
      heading: 'Your login code',
      body: [
        paragraph('Use this code to log in. No password needed.'),
        signInBox({ username: EMAIL, code: CODE, codeLink: codeLink('email') }),
        button('Log me in', LINK),
        small('Did not ask for a code? Someone may have typed your address by mistake. Your account stays safe; you can ignore this.'),
      ].join('\n'),
      footer: 'You got this because a login code was asked for on this account.',
      siteUrl: SITE,
    }),
  },
  recovery: {
    subject: 'Reset your UK Enterprises password',
    html: layout({
      preheader: 'A one-time code to choose a new password.',
      eyebrow: 'Password reset',
      heading: 'Choose a new password',
      body: [
        paragraph('Use this code or the button to log in once and set a new password.'),
        signInBox({ username: EMAIL, code: CODE, codeLink: codeLink('recovery') }),
        button('Set a new password', LINK),
        small('Did not ask for this? Ignore it and your password stays the same.'),
      ].join('\n'),
      footer: 'You got this because a password reset was asked for on this account.',
      siteUrl: SITE,
    }),
  },
  email_change: {
    subject: 'Confirm your new email for UK Enterprises',
    html: layout({
      preheader: 'Confirm the change of email on your account.',
      eyebrow: 'Email change',
      heading: 'Confirm your new email',
      body: [
        paragraph(raw('Your account is moving from <strong>{{ .Email }}</strong> to <strong>{{ .NewEmail }}</strong>. After this, your username is the new address.')),
        signInBox({ username: raw('{{ .NewEmail }}'), code: CODE }),
        button('Confirm the change', LINK),
        small('Did not ask for this? Ignore it and nothing changes.'),
      ].join('\n'),
      footer: 'You got this because an email change was asked for on this account.',
      siteUrl: SITE,
    }),
  },
  reauthentication: {
    subject: 'Your UK Enterprises security code',
    html: layout({
      preheader: 'A code to confirm it is you.',
      eyebrow: 'Security check',
      heading: 'Confirm it is you',
      body: [
        paragraph('Enter this code on the site to finish what you started.'),
        signInBox({ username: EMAIL, code: CODE }),
        small('Did not ask for this? Change your password soon.'),
      ].join('\n'),
      footer: 'You got this because a security check was asked for on this account.',
      siteUrl: SITE,
    }),
  },
}
