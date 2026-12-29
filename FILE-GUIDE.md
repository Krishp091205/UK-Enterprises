# File guide

Where everything is, in plain words. Start with the first table, then open the section you need.

## I want to change…

| What | Go to |
| --- | --- |
| The words or layout of a page | [`src/app`](src/app), in the folder named after the page's address |
| The menu at the top | [`src/components/layout/Header.tsx`](src/components/layout/Header.tsx) |
| How a stone looks in the catalogue | [`src/components/catalogue/StoneCard.tsx`](src/components/catalogue/StoneCard.tsx) |
| The catalogue filters | [`src/components/catalogue/Filters.tsx`](src/components/catalogue/Filters.tsx) |
| Colours and fonts | [`src/app/globals.css`](src/app/globals.css) and [`src/app/layout.tsx`](src/app/layout.tsx) |
| The commission rate, or how rupees and dates are shown | [`src/lib/shared/format.ts`](src/lib/shared/format.ts). The "5% of paid orders" note is typed separately in [`src/app/admin/payments/page.tsx`](src/app/admin/payments/page.tsx). |
| How long a reservation lasts | [`src/lib/orders/reservations.ts`](src/lib/orders/reservations.ts) |
| Stone categories, clarity grades and sort orders | [`src/lib/stones/stones.ts`](src/lib/stones/stones.ts) |
| The certificate labs we accept | [`src/lib/stones/certificates.ts`](src/lib/stones/certificates.ts) (the database holds the same list) |
| Messages on the login and sign-up pages | [`src/lib/accounts/messages.ts`](src/lib/accounts/messages.ts) |

## `src/app`: the pages

Each folder is a web address, so these folders must keep their names. A name in square brackets, such as `[id]`, stands for one particular stone or order. `page.tsx` is what people see, and `actions.ts` is what happens when they press a button.

| Who uses it | Folder | Page |
| --- | --- | --- |
| Everyone | `page.tsx` | Home page |
| Everyone | `catalogue` | All stones, with filters |
| Everyone | `stone/[id]` | One stone |
| Everyone | `login`, `signup`, `set-password` | Signing in and creating an account |
| Everyone | `apply` | Applying to be an approved collector |
| Everyone | `pending` | Shown while an account waits for approval |
| Buyers | `buyer` | Their enquiries, orders and saved stones |
| Buyers | `pay/[orderId]` | Paying for an order |
| Sellers | `seller` | Their listings |
| Sellers | `seller/new`, `seller/[id]/edit` | Adding or editing a stone |
| Admin | `admin` | Overview |
| Admin | `admin/checks` | Checking stones before they go live |
| Admin | `admin/collectors` | Collector applications |
| Admin | `admin/enquiries` | Enquiries and reservations |
| Admin | `admin/payments` | Payments and payouts |
| Admin | `admin/users` | Sellers and private suppliers |
| No one directly | `auth` | Sign-in, sign-up and sign-out actions |
| No one directly | `api/payments/razorpay` | Where Razorpay reports a payment |

## `src/components`: shared pieces of a page

| Folder | What is inside |
| --- | --- |
| `layout` | Header and the demo notice |
| `catalogue` | Stone card and filters |
| `ui` | Buttons, input boxes, page numbers, status labels and the sign-in box |

## `src/lib`: the rules behind the pages

| Folder | What is inside |
| --- | --- |
| `accounts` | Who is signed in, collector applications, demo accounts and login messages |
| `admin` | What an admin can do: approve sellers, check stones, create orders, confirm payments |
| `stones` | Stone details, photos, certificates, search and saved stones |
| `orders` | Order steps and reservations |
| `payments` | Online payments through Razorpay (switched off) |
| `security` | Login limits and blocking of attack tools |
| `shared` | Rupee and date formatting, and the commission |
| `supabase` | The connection to the database |

`src/proxy.ts` runs before every page. Next.js needs it exactly there.

## `supabase`: the database

`migrations` holds the database updates. **Never rename, move or reorder these files.** They run in number order. There is no 0019 here: that number belongs to the login limit fix, which is on its own branch.

## `tests`: automatic checks

| Folder | What it checks | Command |
| --- | --- | --- |
| `unit` | The rules and pages, in the same groups as `src/lib` | `npm test` |
| `db` | The database's own rules (needs a local Supabase) | `npm run test:db` |
| `browser` | The site in a real browser (needs a built site) | `npm run test:e2e` |
| `support` | A small pretend database the unit tests use | |

## `docs`: things to read

| Folder | What is inside |
| --- | --- |
| `guides` | [Run locally](docs/guides/run-locally.md), [deploy](docs/guides/deploy.md), [online payments](docs/guides/online-payments.md) |
| `design` | [What the site should do](docs/design/2026-12-14-uk-enterprises-marketplace-design.md) |
| `plans` | [The original build plan](docs/plans/2026-12-14-uk-enterprises-marketplace.md). It is a record from 14 December, so its file paths are the old ones. |

## Files outside the folders

These are settings. The tools look for them in the main folder, so they stay there.

| File | For |
| --- | --- |
| `package.json`, `package-lock.json` | The packages and commands the site uses |
| `next.config.ts` | Website settings and security headers |
| `tsconfig.json`, `eslint.config.mjs` | Code checking |
| `vitest.config.mts`, `vitest.db.config.mts`, `playwright.config.ts` | Test settings |
| `.env.example` | The list of keys needed. Real keys never go on GitHub. |
| `.gitignore` | What must not be uploaded |
| `AGENTS.md` | Notes for AI coding tools |
