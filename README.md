# Les Retrouvailles

Website for organizing the reunion weekend: a personal page per guest, a poll to pick the
weekend, and a map of who knows whom. The site copy is in French.

Stack: Next.js 15 (App Router), Tailwind v4, Postgres. No Supabase: the app only needs a plain
Postgres connection string, so any provider works (Neon, Supabase, others).

## Run it locally

```bash
npm install
ADMIN_CODE=choose-a-long-code npm run dev
```

With no `DATABASE_URL`, the app uses an embedded Postgres (PGlite) stored in `.data/`. Nothing to
install and no account needed. Open <http://localhost:3000/admin> and enter the code.

To see the site alive with 40 fake guests (never run this against the real database):

```bash
BASE=http://localhost:3000 ADMIN_CODE=choose-a-long-code npm run seed
```

The script prints one fake guest's personal link. Open it to browse as that guest.

## Settings (environment variables)

| Variable | Needed | What it does |
|---|---|---|
| `ADMIN_CODE` | yes | Code for `/admin`, 12 characters or more (shorter codes keep `/admin` closed). 10 wrong codes in 15 minutes from one network address lock that address out for 15 minutes; 50 from all addresses together lock everyone out. |
| `DATABASE_URL` | in production | Postgres connection string. Empty means the embedded dev database. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | optional | Turns on mail sending from `/admin`. With Gmail: `smtp.gmail.com`, `465`, your address, and an app password. |
| `MAIL_FROM` | optional | Sender shown in mails. Defaults to `SMTP_USER`. |

Put them in a local env file for dev and in the Vercel project settings for production. Never
commit them.

## Put it online

1. Create a free Postgres database. Easiest: in Vercel, Storage, add Neon (free plan). It sets
   `DATABASE_URL` on the project for you.
2. `vercel link`, then add `ADMIN_CODE` (and the SMTP variables if you want mails) with
   `vercel env add`.
3. `vercel --prod`.
4. Open `/admin`, enter the code. The tables and the six starting groups are created on first
   load. In the Dates tab, enter the birthday date: the site proposes the candidate weekends.

## How it works

- **Identity:** each guest has a secret personal link (`/i/<token>`). Opening it sets a cookie.
  No password. If the device is already signed in as someone else, the site asks before switching. All database access happens on the server, the browser never talks to Postgres.
- **Candidate weekends:** computed from the birthday date entered in `/admin`: every weekend
  (Friday to Sunday) in the 4 weeks before and after, plus the long weekends with a French public
  holiday in the 4 months before and after. Rules live in `src/lib/weekends.ts`.
- **Poll:** yes / maybe / no per weekend. Score is yes + half of maybe. Names are visible, the
  viewer's friends first. Answers freeze after the deadline or once a date is chosen.
- **Links:** one link per pair, friend or acquaintance. Only the two people involved can create,
  change or delete it. No acceptance step.
- **Map:** unlocks for a guest once they have picked a group and declared a few links (3 by
  default, set in `/admin`).
- **Mails:** stored only with explicit consent. Each mail carries its own unsubscribe link.
- **Deleting a profile:** erases photo, mail, groups, links and answers. The name stays in
  `/admin` only, marked as removed.

## Tests

```bash
npm run build && npm run smoke
```

74 end-to-end checks against a real server on an empty in-memory database. To replay them on
another Postgres (empty and disposable), set `SMOKE_DATABASE_URL`.

## Layout

- `src/lib/schema.ts`: tables and starting data
- `src/lib/db.ts`: database access (Postgres or embedded)
- `src/app/api/do/[action]`: everything a guest can do
- `src/app/api/admin/[action]`: everything the organizer can do
- `src/components/GraphMap.tsx`: the map
