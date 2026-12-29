# Run locally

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
