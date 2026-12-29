# Deploy to Vercel

1. Create a hosted Supabase project, then `npx supabase link` and `npx supabase db push` to apply the migrations. On a site that is already live, run new migrations before the new code goes out: the stone checks page needs 0027.
2. Import the repo in Vercel and set the environment variables: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SITE_URL` (your deployed URL) and `NEXT_PUBLIC_DEMO_MODE`.
3. In Supabase Auth settings set the Site URL to your deployed URL and add `<site>/set-password` to the redirect URLs (collector invites and password resets land there).
4. In Supabase Auth settings, keep email confirmation on, set the minimum password length to 8 (the sign-up form asks for 8) and turn on leaked-password protection.
5. Set up custom SMTP in Supabase (Auth → SMTP). The built-in sender only sends a few emails an hour, which is not enough for sign-up confirmations, collector invites and password resets.
6. Payments: the demo checkout stays off on a live database (only the local seed turns it on). Buyers pay UK Enterprises directly, and an admin enters the payment reference under Admin → Payments to mark the order paid. Buyers can also just enquire or reserve. Online payments (Razorpay payment links, migration 0025) are built but switched off; see [online payments](online-payments.md).
7. Create your admin: sign up, then set `role = 'admin'` and `status = 'approved'` on that profile with the service role (SQL editor).

> **Warning:** set `NEXT_PUBLIC_DEMO_MODE=false` (and do not run the seed, or delete the `@demo.uke` accounts) on any real deployment. Demo mode shows one-click logins with a publicly documented password, including an admin account. The code also keeps demo mode off on Vercel production (`VERCEL_ENV=production`), so it only works locally and on preview deployments.
