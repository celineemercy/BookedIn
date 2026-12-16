# Testing

## Routine checks

Use Node.js 24:

```sh
npm ci
npm test
npm run lint
npm run typecheck
npm run build
```

Unit tests cover scheduling, booking policies, roles, and safe auth redirects. These checks do not require Supabase credentials. Next.js automatically reads `.env.local` during builds; use a clean checkout for a build without credentials.

## Browser checks

Start the app with `npm run dev` in another terminal. Install the Chromium binary used by the installed Playwright version, then run:

```sh
npx playwright-core install chromium
npm run test:ui
```

Alternatively, set `BROWSER_EXECUTABLE` to an installed Chromium/Chrome/Edge executable. Set `SITE_URL` to test a different app origin. `QA_SCREENSHOT` optionally chooses a screenshot output path.

The script checks home, explore, and privacy pages at 390px and 1280px widths for horizontal overflow and serious/critical axe accessibility violations. It does not exercise signed-in workflows or replace manual accessibility testing.

## PostgreSQL checks

Use an empty disposable local PostgreSQL database on `127.0.0.1:55432`, accessible as user `postgres`, and install `psql`. Never run bootstrap or fixture SQL against a hosted or production project. Bootstrap creates mock Supabase-owned schemas and roles.

Apply with `psql -h 127.0.0.1 -p 55432 -U postgres -d postgres -v ON_ERROR_STOP=1 -f FILE` in this order:

1. `tests/sql_bootstrap.sql`
2. Every `supabase/migrations/*.sql` file in filename order, except the hosted extension installer `202610170009_background_extensions.sql` (requires Supabase Cron/pg_net)
3. `tests/sql_booking_verify.sql`
4. `node tests/concurrent-booking.mjs` (uses the fixed disposable connection above)
5. `tests/sql_schedule_verify.sql`

The SQL fixtures mutate the database and are intended for a fresh test cluster. Hosted Supabase Auth, Storage, cron, RLS behavior, and real email delivery still need integration verification on your isolated development project. Verify the buyer, seller, and admin journeys manually before opening bookings.
