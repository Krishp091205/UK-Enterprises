# UK Enterprises — Gem Marketplace Design

Date: 2026-12-14 · Owner: Krish Puthoor · Status: approved 2026-12-14

## Intent

A private, trusted marketplace between high-end buyers (gem collectors, generational jewellers) and sellers of diamonds, gems, pearls and artificial gems. UK Enterprises sits in the middle: every stone is factory-checked before it is listed, and every deal goes through UK Enterprises. Built as a project: real logins and data, demo payments.

## Goals

- Two buyer tiers: **open buyers** (anyone; sign up freely) and **verified collectors** (high-end collectors and generational jewellers; apply first, get login details only after admin approval).
- Stones have a tier: `open` (public catalogue) or `collector` (visible only to verified collectors).
- Two kinds of seller: **open** (outside sellers who list their own stones) and **private** (UK Enterprises' own suppliers, managed by admin).
- No stone is visible to buyers until admin marks it factory-verified.
- Payments panel that looks and behaves real (orders, ₹ amounts, commission, payouts) with no real money.
- Demo mode: seeded data and one-click demo logins so anyone can try all three roles.

## Non-goals

- Real payment processing (can be swapped in later via Razorpay).
- Shipping, logistics, invoices/GST, chat, mobile app, multiple languages.

## Anti-goals (failure even if it works)

- The source/origin location of any stone is ever shown or stored. **There is no location/origin-place field anywhere in the schema.**
- Buyers see seller identities, or sellers see buyer identities. All contact goes through UK Enterprises.
- Anyone who is not a verified collector sees a collector-tier stone.

## Constraints

- Stack already chosen in the project log: GitHub, Vercel, Supabase.
- All prices in Indian rupees (₹, Indian digit grouping e.g. 3,53,600).
- Stone value is driven by clarity ("how clean"), authenticity (natural / lab-grown / artificial) and carat.

## Approaches

1. **Next.js + Supabase + Vercel, demo payments** — real auth, DB, storage; mock payment step. **Picked**, together with 3 as a built-in demo mode.
2. Same with Razorpay test mode — more convincing, needs a Razorpay account, ~1 extra day. Deferred.
3. Frontend-only with fake data — fastest, but roles don't really work. Folded into 1 as "demo mode" (seed data + demo logins).

## Design

### Roles and access

| Role | Gets in by | Can |
|---|---|---|
| Open buyer | Signs up freely | Browse open-tier verified stones, enquire, reserve, own orders, demo-pay |
| Verified collector | Applies with email → admin approves → invite email to set password | Everything an open buyer can, plus collector-tier stones |
| Open seller | Sign up → admin approves | Submit stones, see own stones' status, own sales and payouts |
| Private supplier | Created by admin | Same as seller; stones labelled "UK Enterprises Collection" |
| Admin | Seeded account | Approve users, factory-verify stones, handle enquiries, create orders, payments panel |

Pending/rejected sellers see only a "waiting for approval" page.

### Collector application flow

1. `/apply` form: full name, email, phone, business or collection name, city, short note (e.g. years in trade). No password field.
2. Saved to `collector_applications` (status `pending`); applicant sees "We'll email you once approved."
3. Admin → Collectors tab: approve or reject.
4. Approve → server calls Supabase `auth.admin.inviteUserByEmail`; the applicant gets an email link to set their password; profile created with role `buyer`, buyer_tier `collector`.
5. No ID or password exists for a collector before approval.

### Pages

- `/` landing: who it's for, "Factory verified" promise, Browse catalogue / Apply as collector / Sell with us.
- `/login`, `/signup` (open buyer or seller; business name), `/apply` (collector application). Login page has demo buttons: Buyer / Seller / Admin.
- `/catalogue`: public for open-tier stones (login needed to enquire/reserve); collectors also see collector-tier stones, marked "Collector Reserve". Cards (photo, title, carat, clarity, type, "Factory verified" badge, price or "Price on request"). Filters: category, type (natural/lab/artificial), carat range, clarity, price range. Sort by price/carat/newest.
- `/stone/[id]`: photos, full grading (carat, clarity, colour, cut), certificate PDF (signed URL), price, seller label (never the name: "UK Enterprises Collection" or "Verified seller"), **Enquire** and **Reserve** buttons.
- `/seller`: my stones with status; "Add stone" form (all grading fields, photos, certificate upload, asking price); my sales and payouts.
- `/buyer`: my enquiries, reservations, orders with "Pay (demo)".
- `/admin`: tabs — Collectors (applications), Users (approve sellers, create private supplier), Stone checks (pending → verify/reject with note), Enquiries (reply, convert to order at agreed price), **Payments**.

### Payments panel (admin)

- Summary tiles: total sales ₹, commission earned ₹, pending payments, payouts due.
- Orders table: order no., stone, buyer (admin only), amount ₹, commission ₹, seller payout ₹, status `awaiting_payment → paid → payout_pending → paid_out`.
- Actions: mark payout done. Buyer's "Pay (demo)" shows a checkout-style screen (UPI / card / net-banking tabs, fake), then marks the order `paid` with a demo reference.
- Commission: 5% of the order amount, one constant. Private-supplier stones: commission shown, payout goes to UK Enterprises.
- Banner on payment screens: "Demo mode — no real money is charged."

### Data (Supabase Postgres)

- `profiles`: id (= auth user), role `buyer|seller|admin`, buyer_tier `open|collector|null`, seller_kind `open|private|null`, full_name, business_name, status `pending|approved|rejected`.
- `stones`: id, seller_id, title, tier `open|collector` (set by admin at verification), category `diamond|gem|pearl|artificial`, nature `natural|lab_grown|artificial`, carat numeric, clarity `FL|IF|VVS1|VVS2|VS1|VS2|SI1|SI2|I1|I2|I3` (null for pearls), colour text, cut text, price_inr bigint null (= on request), photos text[], certificate_path, status `pending_check|verified|rejected|reserved|sold`, check_note, created_at.
- `enquiries`: id, stone_id, buyer_id, message, admin_reply, status `open|replied|closed`, created_at.
- `orders`: id, stone_id, buyer_id, amount_inr, commission_inr, status (above), payment_ref, created_at.
- `collector_applications`: id, full_name, email, phone, business_name, city, note, status `pending|approved|rejected`, created_at. Insert-only for the public; admin reads/updates.
- Row Level Security: anyone reads `verified`/`reserved` stones with tier `open`; only collectors also read tier `collector`; sellers read/write own stones (cannot set status); admin all. Buyers read own enquiries/orders; sellers read orders for own stones without buyer id (via a view).
- Storage: `stone-photos` (readable by approved users), `certificates` (private; signed URLs).

### Demo mode

Seed script: admin, 1 open buyer, 1 verified collector, 2 pending collector applications, 1 open seller, 1 private supplier, ~12 stones across all categories and statuses, a few enquiries and orders in every payment status. Demo login buttons: Buyer, Collector, Seller, Admin.

## Builder's calls (checkable)

- 5% commission (confirmed by owner); reservation holds until admin releases or converts it to an order.
- Email + password auth (Supabase); no email verification in demo.
- Seed photos are placeholders.
- Visual style: dark, luxury jeweller look; exact styling left to the builder.

## Left to the builder

Component structure, styling details, form validation messages, seed content.
