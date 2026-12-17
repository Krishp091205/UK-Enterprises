// Writes the Supabase auth email templates (invite, confirm, login link, reset, email change, reauthentication)
// to supabase/templates/*.html. Run: npm run email:templates
// Local Supabase reads them through supabase/config.jsonc; on the live project, paste each file into
// Authentication > Emails > Templates, with the subject printed below.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { AUTH_TEMPLATES } from '../src/lib/email/authTemplates'

const dir = join(process.cwd(), 'supabase', 'templates')
mkdirSync(dir, { recursive: true })
for (const [name, t] of Object.entries(AUTH_TEMPLATES)) {
  writeFileSync(join(dir, `${name}.html`), t.html.endsWith('\n') ? t.html : t.html + '\n')
  console.log(`${name}.html  subject: ${t.subject}`)
}
