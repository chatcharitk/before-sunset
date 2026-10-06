# Eat Sight Story · ระบบจัดการโต๊ะ

Table & booking system for Eat Sight Story (riverside, Wat Arun view).

- **Staff app** (`/`): timeline, floor plan + layout editor, phone/LINE/walk-in entry, history. Behind a shared staff password.
- **Guest booking page** (`/book`): public, mobile-first. Share this link on the website and LINE / WhatsApp profiles.

Stack: Vite + React (static) · one Vercel Function for the API (`api/index.ts` → `server/router.ts`) · Neon Postgres.

## Deploy (Vercel + Neon)

1. Push this repo to GitHub, then in Vercel: **Add New → Project → import the repo**. The Vite preset is detected; keep the defaults.
2. In the Vercel project: **Storage → Create Database → Neon** (or connect an existing Neon project). This adds `DATABASE_URL` to the project's environment variables.
3. **Settings → Environment Variables**, add for Production (and Preview if you use it):
   - `STAFF_PASSWORD` — the staff login. Use a long passphrase.
   - `SESSION_SECRET` — 32+ random characters: `openssl rand -base64 48`
   - `ONLINE_BOOKING` — leave unset to keep the public `/book` page closed; set to `on` to accept online bookings.
4. Create the tables once, from your machine:
   ```bash
   npx vercel link
   npx vercel env pull .env.local
   npm run db:migrate
   ```
   The migration is idempotent; **re-run it after every update that changes `db/schema.sql`** (e.g. the per-layout capacity column).
5. Redeploy (Deployments → ⋯ → Redeploy) so the new env vars are picked up. Open `/`, sign in, and share `/book`.

## Local development

```bash
npm install
cp .env.example .env.local   # fill in values, or `vercel env pull .env.local`
npm run db:migrate
npm run dev                  # http://localhost:5173 (API served by Vite)
```

A `localhost` `DATABASE_URL` (e.g. Postgres.app: `postgresql://<you>@localhost:5432/eatsight`) uses node-postgres;
anything else uses Neon's serverless driver.

## How it works

- `shared/rules.ts` — booking rules used by both browser and API: guests-in-house limit (checked every 15 min),
  15-min table turnover buffer, slots, Bangkok time.
- Capacity is set per layout in the layout editor: a total for the restaurant plus optional per-floor limits.
  The total is checked on every booking; a floor limit is checked when tables are assigned
  (a booking counts toward the floor of its first table). Layouts without a setting default to 80.
- Staff can edit a booking's name, contact, date, time, duration, party size, channel and note. Moving it to
  another date clears its tables (that day may use another layout).
- Table names are editable (unique per floor). Bookings reference tables by a stable internal id, so renaming
  never detaches a booking.
- Every write runs in a transaction holding a per-date advisory lock, so two staff (or a guest and staff) can't
  double-book a table or overfill the house at the same moment. The browser checks first for instant feedback;
  the server has the final say and the UI rolls back with the server's reason if rejected.
- Staff screens refresh every 30 s and on window focus, so several devices stay in sync.
- Auth: shared password → signed HttpOnly cookie (14 days). Mutating requests must be JSON (blocks cross-site forms).
  Login is rate-limited to 10 tries / 15 min per IP; public bookings to 8 / hour per IP, plus a honeypot field.

| Path | Purpose |
| --- | --- |
| `db/schema.sql`, `scripts/migrate.ts` | Schema + default floor layout |
| `server/router.ts` | All API routes |
| `server/db.ts`, `server/auth.ts` | DB access (Neon / local pg), session cookie |
| `src/store.ts` | Staff app state, API sync, drag logic |
| `src/guest/` | Public booking flow |
| `design/` | Original Claude Design file and floor-plan photos |

## Not built yet

- Deposits / online payment (PromptPay, cards).
- Automatic confirmations: the guest page says the restaurant will confirm via LINE / WhatsApp / email / SMS, so staff currently do that by hand.
- Guest self-service cancel / change, English version of the guest page.
- Hero photo: put an image at `public/hero.jpg` (shown on the guest page; a placeholder is used until then).
