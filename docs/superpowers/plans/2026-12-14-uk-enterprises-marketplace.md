# UK Enterprises Marketplace Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A private gem marketplace (open buyers, verified collectors, open sellers, private suppliers, admin) with factory-check gating, collector approval by invite, and a demo payments panel.

**Architecture:** Next.js App Router app; all data and auth in Supabase (Postgres + RLS + Storage). Access rules live in RLS and DB triggers, not only in the UI. Server actions do writes; admin-only operations use the service-role client on the server.

**Tech Stack:** Next.js 15 (TypeScript, Tailwind), @supabase/supabase-js, @supabase/ssr, Supabase CLI (local, Docker), Vitest. No other dependencies.

**Spec:** `docs/superpowers/specs/2026-12-14-uk-enterprises-marketplace-design.md`

## Global Constraints

- No column, field, label or copy anywhere stores or shows a stone's source/origin location.
- Buyers never see seller names; sellers never see buyer identities. Seller label is exactly "UK Enterprises Collection" (private) or "Verified seller" (open).
- Prices are ₹ with Indian grouping (`₹3,53,600`); `price_inr = null` shows "Price on request".
- Commission = 5% of order amount, rounded to nearest rupee, one constant `COMMISSION_RATE = 0.05`.
- Order status flow: `awaiting_payment → paid → payout_pending → paid_out`.
- Collectors get no account before admin approval; approval sends a Supabase invite email.
- Payment screens show the banner "Demo mode — no real money is charged."
- Secrets only in `.env.local` (git-ignored); service-role key only used server-side.

## Review Focus

1. A seller sets their own stone to `verified` (or changes `tier`) by calling the API directly → refused (Task 2 trigger test).
2. An open buyer or anonymous visitor opens `/stone/<collector-tier id>` by URL → not found (Task 2 RLS test, Task 5).
3. Reserve on a stone already `reserved`/`sold` → refused, no second reservation (Task 2 test).
4. Approving the same collector application twice, or an email that already has an account → no duplicate user, clear error (Task 4 test).
5. Certificate file fetched without a signed URL → denied (Task 2 storage test).

## File Structure

```
src/lib/format.ts            formatINR, commission, COMMISSION_RATE
src/lib/orders.ts            ORDER_FLOW, nextStatus
src/lib/stones.ts            parseFilters, sellerLabel, CLARITY_GRADES
src/lib/payments.ts          paymentsSummary
src/lib/supabase/{client,server,admin}.ts   browser / server (cookies) / service-role clients
src/lib/auth.ts              getProfile, requireRole
src/middleware.ts            session refresh
src/app/(public)/page.tsx, catalogue/, stone/[id]/, apply/, login/, signup/
src/app/buyer/, seller/, admin/ (tabs: collectors, users, checks, enquiries, payments)
src/app/pay/[orderId]/       demo checkout
src/components/              StoneCard, Filters, DemoBanner, StatusBadge
supabase/migrations/0001_init.sql   tables, enums, RLS, triggers, buckets
scripts/seed.ts              demo users + data via admin API
tests/*.test.ts              unit; tests/db/*.test.ts integration against local Supabase
```

---

### Task 1: Scaffold + money/format helpers

**Files:** Create project root files, `src/lib/format.ts`, `tests/format.test.ts`, `vitest.config.ts`, `.env.example`

**Interfaces:** Produces `formatINR(n: number | null): string`, `commission(amountInr: number): number`, `COMMISSION_RATE`.

- [ ] Step 1: `npx create-next-app@latest . --ts --tailwind --app --src-dir --eslint --use-npm --no-import-alias`, then `npm i @supabase/supabase-js @supabase/ssr` and `npm i -D vitest tsx`; add `"test": "vitest run"`.
- [ ] Step 2: Failing tests:
```ts
expect(formatINR(353600)).toBe('₹3,53,600')
expect(formatINR(47500)).toBe('₹47,500')
expect(formatINR(null)).toBe('Price on request')
expect(commission(353600)).toBe(17680)
expect(commission(999)).toBe(50)
```
- [ ] Step 3: `npm test` → FAIL. Implement with `Intl.NumberFormat('en-IN')`. `npm test` → PASS.
- [ ] Step 4: `.env.example` with `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_DEMO_MODE=true`. Commit "scaffold app and money helpers".

### Task 2: Database schema, RLS, triggers, storage

**Files:** `supabase/migrations/0001_init.sql`, `tests/db/rls.test.ts`, `tests/db/helpers.ts`

**Interfaces:** Tables/columns exactly as the spec's Data section (`profiles`, `stones`, `collector_applications`, `enquiries`, `orders`). Produces SQL function `reserve_stone(stone uuid) returns uuid` (enquiry id) and view `seller_orders` (orders for the caller's stones, no `buyer_id`). `tests/db/helpers.ts` exports `asUser(role: 'anon'|'open_buyer'|'collector'|'seller'|'admin'): Promise<SupabaseClient>` creating throwaway users via the service client.

- [ ] Step 1: `npx supabase init && npx supabase start`; put local keys in `.env.local`.
- [ ] Step 2: Failing tests in `rls.test.ts`:
  - anon and open_buyer see a verified `open` stone, not a verified `collector` stone, not a `pending_check` stone.
  - collector sees both verified tiers.
  - seller inserting a stone gets `status='pending_check'` even if they send `verified`; seller update of `status` or `tier` → error.
  - `reserve_stone` on a `verified` stone → status `reserved`; second call → error `stone not available`.
  - anon can insert into `collector_applications`, cannot select from it.
  - `certificates` object: download by open_buyer without signed URL → error.
  - `information_schema.columns` has no column named like `%origin%|%source%|%location%` in `stones`.
- [ ] Step 3: `npx vitest run tests/db` → FAIL. Write migration: enums, tables, `is_admin()` / `is_collector()` security-definer helpers, RLS per spec, `BEFORE INSERT/UPDATE` trigger on `stones` that forces `pending_check` and blocks status/tier change unless `is_admin()`, `reserve_stone` (row lock, checks `verified`), buckets `stone-photos` (authenticated read) and `certificates` (private). `npx supabase db reset`.
- [ ] Step 4: `npx vitest run tests/db` → PASS. Commit "schema, RLS and storage".

### Task 3: Auth, roles, login/signup with demo buttons

**Files:** `src/lib/supabase/{client,server,admin}.ts`, `src/lib/auth.ts`, `src/middleware.ts`, `src/app/login/page.tsx`, `src/app/signup/page.tsx`, `src/app/pending/page.tsx`, `tests/auth.test.ts`

**Interfaces:** Produces `getProfile(): Promise<Profile | null>`, `requireRole(role: Role | Role[], opts?: { tier?: 'collector' }): Promise<Profile>` (redirects to `/login` or `/pending`), type `Profile`, `Role`.

- [ ] Step 1: Failing test: `homeFor(profile)` returns `/admin` for admin, `/seller` for approved seller, `/pending` for pending seller, `/catalogue` for buyers.
- [ ] Step 2: Implement `homeFor` in `src/lib/auth.ts`; clients per @supabase/ssr docs; middleware refreshes session.
- [ ] Step 3: Signup = email, password, full name, business name, role `buyer` (status approved, tier open) or `seller` (status pending, kind open); profile row created by a DB trigger on `auth.users` insert reading `raw_user_meta_data`. Login page shows demo buttons (Buyer, Collector, Seller, Admin) only when `NEXT_PUBLIC_DEMO_MODE=true`, signing in with seeded credentials.
- [ ] Step 4: `npm test` → PASS; manual: sign up a seller → lands on `/pending`. Commit "auth and roles".

### Task 4: Collector application + admin approval

**Files:** `src/app/apply/page.tsx`, `src/app/apply/actions.ts`, `src/app/admin/collectors/page.tsx`, `src/app/admin/collectors/actions.ts`, `tests/db/collectors.test.ts`

**Interfaces:** Produces `submitApplication(form: FormData): Promise<{ ok: true } | { error: string }>`, `approveApplication(id: string): Promise<{ ok: true } | { error: string }>`, `rejectApplication(id: string)`.

- [ ] Step 1: Failing tests: approve → `auth.users` has the email, profile `role='buyer', buyer_tier='collector', status='approved'`, application `approved`; approve again → `{ error: 'Already processed' }`, still one user; application whose email already has an account → existing profile upgraded to collector, no new user; submit with missing email → error.
- [ ] Step 2: Implement: form fields per spec (no password); approve uses admin client `auth.admin.inviteUserByEmail(email, { data: {...}, redirectTo: <site>/set-password })`; add `src/app/set-password/page.tsx` that calls `updateUser({ password })`.
- [ ] Step 3: Tests PASS; manual: apply → Inbucket (`localhost:54324`) shows the invite → set password → sees Collector Reserve. Commit "collector applications".

### Task 5: Catalogue and stone page

**Files:** `src/lib/stones.ts`, `src/app/catalogue/page.tsx`, `src/app/stone/[id]/page.tsx`, `src/components/{StoneCard,Filters}.tsx`, `tests/stones.test.ts`

**Interfaces:** Produces `CLARITY_GRADES` (`['FL','IF','VVS1','VVS2','VS1','VS2','SI1','SI2','I1','I2','I3']`), `parseFilters(params: URLSearchParams): StoneFilters`, `sellerLabel(kind: 'open'|'private'): string`.

- [ ] Step 1: Failing tests: `sellerLabel('private') === 'UK Enterprises Collection'`, `sellerLabel('open') === 'Verified seller'`; `parseFilters` reads `category, nature, minCarat, maxCarat, clarity, minPrice, maxPrice, sort`, drops invalid values (e.g. `clarity=ZZ`, `minCarat=abc`).
- [ ] Step 2: Implement; pages query via server client (RLS does tier filtering), filters via URL params, `notFound()` when the stone query returns nothing. Collector-tier cards get a "Collector Reserve" tag; every card shows "Factory verified". Certificate link = signed URL (60 s) created server-side for logged-in users only. Enquire/Reserve buttons → `/login` if logged out.
- [ ] Step 3: Tests PASS; manual: logged out sees only open stones; collector URL as open buyer → 404. Commit "catalogue and stone page".

### Task 6: Seller dashboard

**Files:** `src/app/seller/page.tsx`, `src/app/seller/new/page.tsx`, `src/app/seller/actions.ts`

**Interfaces:** Consumes `requireRole('seller')`, `formatINR`, `CLARITY_GRADES`. Produces `createStone(form: FormData)`.

- [ ] Step 1: Form: title, category, nature, carat, clarity (hidden for pearls), colour, cut, asking price (blank = on request), photos (≤ 6), certificate PDF. Uploads to `stone-photos/<uid>/…`, `certificates/<uid>/…`.
- [ ] Step 2: Dashboard lists own stones with `StatusBadge` and `check_note`; sales from `seller_orders` with payout status.
- [ ] Step 3: Manual: seller adds stone → shows "Factory check pending", absent from catalogue. Commit "seller dashboard".

### Task 7: Buyer flow + demo payment

**Files:** `src/lib/orders.ts`, `src/app/stone/[id]/actions.ts`, `src/app/buyer/page.tsx`, `src/app/pay/[orderId]/page.tsx`, `src/app/pay/[orderId]/actions.ts`, `src/components/DemoBanner.tsx`, `tests/orders.test.ts`

**Interfaces:** Produces `ORDER_FLOW`, `nextStatus(s: OrderStatus): OrderStatus | null`, actions `sendEnquiry(stoneId, message)`, `reserve(stoneId)` (calls `reserve_stone`), `payDemo(orderId, method: 'upi'|'card'|'netbanking')`.

- [ ] Step 1: Failing tests: `nextStatus('awaiting_payment')==='paid'`, `'paid'→'payout_pending'`, `'payout_pending'→'paid_out'`, `'paid_out'→null`.
- [ ] Step 2: Implement; `payDemo` only for the order's buyer and only from `awaiting_payment`, sets `paid` and `payment_ref = 'DEMO-' + random`. Pay page: UPI / Card / Net banking tabs (fake inputs), amount via `formatINR`, `DemoBanner`.
- [ ] Step 3: Tests PASS; manual: buyer pays a seeded order → "Paid". Commit "buyer flow and demo payment".

### Task 8: Admin area + payments panel

**Files:** `src/lib/payments.ts`, `src/app/admin/layout.tsx` (tabs), `src/app/admin/{users,checks,enquiries,payments}/page.tsx`, `src/app/admin/actions.ts`, `tests/payments.test.ts`

**Interfaces:** Consumes `commission`, `nextStatus`. Produces `paymentsSummary(orders: {amount_inr:number; commission_inr:number; status:OrderStatus}[]): { totalSales; commissionEarned; pendingPayments; payoutsDue }` (all ₹ numbers), actions `approveSeller`, `createPrivateSupplier(email, name)`, `verifyStone(id, tier, note)`, `rejectStone(id, note)`, `replyEnquiry(id, text)`, `createOrder(enquiryId, amountInr)`, `releaseReservation(stoneId)`, `markPayout(orderId)`.

- [ ] Step 1: Failing tests on `paymentsSummary` with 4 orders (one per status, amounts 100000/200000/300000/400000): totalSales counts paid+payout_pending+paid_out = 900000; commissionEarned = 45000; pendingPayments = 100000; payoutsDue = sum of (amount − commission) for `payout_pending` = 285000.
- [ ] Step 2: Implement; `createOrder` stores `commission_inr = commission(amount)`, sets stone `reserved`; `markPayout` advances `paid → payout_pending → paid_out` via `nextStatus`; marking an order `paid_out` sets the stone `sold`. Payments tab: four tiles + orders table (order no., stone, buyer, amount, commission, payout, status, action).
- [ ] Step 3: Tests PASS; manual: full loop enquiry → order → demo pay → payout → sold. Commit "admin and payments panel".

### Task 9: Seed, demo mode, landing, deploy

**Files:** `scripts/seed.ts`, `src/app/page.tsx`, `README.md`

- [ ] Step 1: `scripts/seed.ts` (run `npx tsx scripts/seed.ts`, idempotent by email): admin, open buyer, collector, open seller, private supplier (password `Demo@12345`), 2 pending applications, 12 stones (all categories/natures, both tiers, every status), enquiries, one order per status. Placeholder photos from `public/demo/`.
- [ ] Step 2: Landing page: headline, "Factory verified" promise, buttons Browse catalogue / Apply as collector / Sell with us. Dark luxury styling via the frontend-design skill.
- [ ] Step 3: README: local run (`npx supabase start`, seed, `npm run dev`), Vercel deploy with a hosted Supabase project (push migration with `npx supabase db push`, set the 4 env vars, set Auth Site URL).
- [ ] Step 4: `npm test && npm run build` → all pass. Commit "seed, demo mode, landing".
