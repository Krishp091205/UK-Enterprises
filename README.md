# UK Enterprises

A private marketplace for diamonds, gems, pearls and artificial stones. Open buyers browse a public catalogue, approved collectors also see the Collector Reserve, sellers list stones, and every stone is factory-checked by an admin before it goes live. Built with Next.js 16, Supabase (Postgres, RLS, Storage, Auth) and Tailwind 4. Buyers enquire, reserve, or pay UK Enterprises directly; an admin confirms each payment. The card checkout is a demo that stays off on a live database.

## Run locally

Requires Node 20+ and Docker.

```bash
npm install
npx supabase start                 # local Postgres/Auth/Storage, applies migrations
cp .env.example .env.local         # then fill in the keys from `npx supabase status`
npx tsx scripts/seed.ts            # demo accounts, stones, enquiries, orders
npm run dev
```

In `.env.local` set `NEXT_PUBLIC_SUPABASE_URL` (http://127.0.0.1:55321), `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_DEMO_MODE=true` and `NEXT_PUBLIC_SITE_URL=http://localhost:3000`.

| What | URL |
| --- | --- |
| App | http://localhost:3000 |
| Supabase Studio | http://127.0.0.1:55323 |
| Local mail (invites, resets) | http://127.0.0.1:55324 |

Before a demo: `npx supabase db reset && npx tsx scripts/seed.ts` (DB tests leave rows behind).

The seed is idempotent; run it again any time to refresh the demo data. It refuses to run against a non-local Supabase unless `SEED_ALLOW_REMOTE=true` is set (it creates demo accounts with a public password). `npx supabase db reset` wipes everything (re-run the seed afterwards).

## Demo logins

Password for all accounts: `Demo@12345`. The login page shows one-click buttons for the first four while `NEXT_PUBLIC_DEMO_MODE=true`.

| Role | Email |
| --- | --- |
| Buyer (open) | buyer@demo.uke |
| Collector | collector@demo.uke |
| Seller (open) | seller@demo.uke |
| Private supplier ("UK Enterprises Collection") | private@demo.uke |
| Admin | admin@demo.uke |

## Tests

```bash
npm test          # unit tests
npm run test:db   # integration tests against the local Supabase (must be running)
npm run build     # production build
```

## Deploy to Vercel

1. Create a hosted Supabase project, then `npx supabase link` and `npx supabase db push` to apply the migrations.
2. Import the repo in Vercel and set the environment variables: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SITE_URL` (your deployed URL) and `NEXT_PUBLIC_DEMO_MODE`.
3. In Supabase Auth settings set the Site URL to your deployed URL and add `<site>/set-password` to the redirect URLs (collector invites and password resets land there).
4. In Supabase Auth settings, keep email confirmation on, set the minimum password length to 8 (the sign-up form asks for 8) and turn on leaked-password protection.
5. Set up custom SMTP in Supabase (Auth → SMTP). The built-in sender only sends a few emails an hour, which is not enough for sign-up confirmations, collector invites and password resets.
6. Payments: the demo checkout stays off on a live database (only the local seed turns it on). Buyers pay UK Enterprises directly, and an admin enters the payment reference under Admin → Payments to mark the order paid. Buyers can also just enquire or reserve. Online payments (Razorpay payment links, migration 0025) are built but switched off; see below.
7. Create your admin: sign up, then set `role = 'admin'` and `status = 'approved'` on that profile with the service role (SQL editor).

## Online payments (switched off)

Buyers can pay an order on Razorpay's own hosted page (UPI, card or net banking), so no card details or outside scripts touch this site. Razorpay tells the site through a signed webhook, which only records the payment; an admin still marks the order paid under Admin → Payments, where the Razorpay payment id is filled in for them. A payment for the wrong amount or currency is flagged there instead.

It stays off until both switches are on:

1. Server: `ONLINE_PAYMENTS=on`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET` set in Vercel.
2. Database: `update payment_settings set online_checkout = true;` (after migration 0025).

In Razorpay, add a webhook to `<site>/api/payments/razorpay` with the same webhook secret and the events `payment_link.paid`, `payment_link.expired` and `payment_link.cancelled`. Try it with `rzp_test_` keys on a preview deployment first. To switch off again, set `online_checkout = false` or remove `ONLINE_PAYMENTS`.

> **Warning:** set `NEXT_PUBLIC_DEMO_MODE=false` (and do not run the seed, or delete the `@demo.uke` accounts) on any real deployment. Demo mode shows one-click logins with a publicly documented password, including an admin account. The code also keeps demo mode off on Vercel production (`VERCEL_ENV=production`), so it only works locally and on preview deployments.
