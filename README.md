# UK Enterprises

A private marketplace for diamonds, gems, pearls and artificial stones. Open buyers browse a public catalogue, approved collectors also see the Collector Reserve, sellers list stones, and every stone is factory-checked by an admin before it goes live. Built with Next.js 16, Supabase (Postgres, RLS, Storage, Auth) and Tailwind 4. Buyers enquire, reserve, or pay UK Enterprises directly; an admin confirms each payment. The card checkout is a demo that stays off on a live database.

**Looking for something? Open the [file guide](FILE-GUIDE.md).** It says in plain words what every folder holds.

## Folders

| Folder | What is inside |
| --- | --- |
| [`src/app`](src/app) | The pages of the website. Folder names match the web addresses. |
| [`src/components`](src/components) | Pieces of a page used in more than one place, such as the header and the stone card |
| [`src/lib`](src/lib) | The rules behind the pages, grouped by subject |
| [`supabase`](supabase) | The database: numbered updates, run in order |
| [`tests`](tests) | Automatic checks that the site works |
| [`scripts`](scripts) | Helper commands, such as filling in demo data |
| [`docs`](docs) | Guides, the design and the build plan |

## Guides

- [Run the site on your computer](docs/guides/run-locally.md), with the demo logins and test commands
- [Put the site online](docs/guides/deploy.md)
- [Online payments](docs/guides/online-payments.md) (built, switched off)

> **Warning:** set `NEXT_PUBLIC_DEMO_MODE=false` (and do not run the seed, or delete the `@demo.uke` accounts) on any real deployment. Demo mode shows one-click logins with a publicly documented password, including an admin account. The code also keeps demo mode off on Vercel production (`VERCEL_ENV=production`), so it only works locally and on preview deployments.
