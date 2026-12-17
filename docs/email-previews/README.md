# Email previews (17 Dec 2026)

Static previews of the redesigned emails on this branch. Open `index.html` in a browser and pick an email.

- 6 alerts the site sends: seller new enquiry, admin new reservation, buyer reply, buyer reservation receipt, buyer reservation released, admin new collector application.
- 6 Supabase sign-in emails: invite, confirmation, magic link (login code), recovery, email change, reauthentication.

Names, stones and codes are samples. The real templates live in `supabase/templates` and `src/lib/email`. These files are for viewing only; nothing in the app reads them.
