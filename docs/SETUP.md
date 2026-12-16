# Setup and deployment

## Environment variables

Use a separate Supabase project for development. Copy `.env.example` to `.env.local` for Next.js, or `.env` for Docker Compose. Existing shell variables take precedence. Never commit filled environment files.

| Variable | Source and purpose |
| --- | --- |
| `NEXT_PUBLIC_SITE_URL` | App origin, such as `http://localhost:3000`; used for auth and email links |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL from project connection settings |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Project publishable key for browser/server sessions; requires RLS |
| `SUPABASE_SERVICE_ROLE_KEY` | Legacy service-role API key from your development project; server only, bypasses RLS; needed for server mutations |
| `RESEND_API_KEY` | Resend API key for booking notifications; optional until email is exercised |
| `EMAIL_FROM` | Sender on a verified Resend domain |
| `CRON_SECRET` | Random server secret shared with the scheduled email caller |
| `NEXT_PUBLIC_OPERATOR_NAME` | Your published operator name; required by the server launch gate |
| `NEXT_PUBLIC_PRIVACY_CONTACT_EMAIL` | Published privacy contact; required by the server launch gate |
| `BOOKING_LAUNCH_READY` | `false` by default; set `true` only when ready to receive requests |
| `ALLOW_DEMO_SEED` | Optional `true` opt-in to mutate a disposable development project with seed scripts |
| `PREVIEW_BUYER_EMAIL`, `PREVIEW_SELLER_EMAIL`, `PREVIEW_ADMIN_EMAIL` | Optional seed identity overrides; defaults use `.test` addresses |

`NEXT_PUBLIC_*` values are embedded in browser assets at build time. Rebuild after changing them. Keep privileged keys private even when contributing to a public repository. Generate a cron secret locally with:

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

## Database and authentication

1. Create a Supabase development project.
2. Apply **every** SQL file in `supabase/migrations/` in filename order, including `202612140001_rbac_roles.sql`. Use the Supabase SQL editor or your migration tooling. The repository does not include a complete Supabase CLI local stack configuration. Migration 007 rejects existing owners with multiple businesses; consolidate those records first.
3. Enable email/password authentication and configure the site URL and allowed callback `http://localhost:3000/auth/callback`. Add your deployed origin's callback when deploying. Configure confirmation and password recovery email delivery in Supabase Auth. Production Auth SMTP is configured separately from the application's Resend API integration.
4. Register users. All new accounts start as buyers. In the trusted SQL editor, grant a role to a verified identity:

```sql
-- Replace with the exact email of your registered operator.
update public.profiles
set role = 'admin'
where id = (select id from auth.users where email = 'operator@example.com');

-- Grant a seller access before onboarding at /seller/start.
update public.profiles
set role = 'seller'
where id = (select id from auth.users where email = 'seller@example.com');
```

The role trigger synchronizes `is_admin`; do not set that flag alone. `/admin` reviews business submissions. Browser clients cannot assign roles.

## Optional demo data

Use only a disposable development project. Set `ALLOW_DEMO_SEED=true` in `.env.local`, then run:

```sh
npm run seed:preview
npm run seed:umkm
```

The account seed creates or resets buyer, seller, and admin accounts, confirms their emails, and writes random passwords to `.preview-credentials.local.json`. Re-running resets their passwords. The business seed updates demo shops, services, hours, favorites, and sample booking/review data; it temporarily opens the database booking gate while creating fixtures. Never run these scripts against production. The opt-in is a safeguard, not automatic environment detection. Keep the generated credential file private; it is excluded from Git and Docker builds. Restrict its filesystem permissions, particularly on Windows where POSIX file modes are not an access-control guarantee.

Demo bookings require verified buyer emails in `public.demo_buyer_emails`; the account seed adds its buyer. To add another designated buyer from a trusted SQL session:

```sql
insert into public.demo_buyer_emails(email)
values ('buyer@example.com') on conflict do nothing;
```

## Email and scheduling

Set `RESEND_API_KEY`, `EMAIL_FROM`, and `CRON_SECRET`. Enable Supabase Cron and `pg_net`; create Vault secrets named `bookedin_app_url` (HTTPS origin without a trailing slash) and `bookedin_cron_secret` (matching `CRON_SECRET`). Apply `supabase/cron.sql` after migrations. The jobs expire pending bookings and process email every five minutes. Inspect job history and `email_outbox` for failures. Never place literal production tokens in committed SQL.

## Opening bookings

Verify auth and transactional email, privacy contact details, seller approval, photos, location, services, hours, cancellation, expiry, and conflicting requests using separate buyer/seller identities. Then set `BOOKING_LAUNCH_READY=true`, fill both public operator/contact variables, and enable the database gate:

```sql
update public.platform_settings
set enabled = true, updated_at = now()
where key = 'bookings_open';
```

Set `enabled = false` to stop new requests immediately. Existing bookings remain manageable.

## Docker

```sh
cp .env.example .env
# Fill your development values before building.
docker compose up --build
```

Open port 3000. Set shell variable `PORT` to change the host port. Public configuration is passed during build; private values are injected at runtime. `/api/health` is a process liveness check, not a database or email readiness check.

For a direct build, pass public Supabase values and any public operator/contact values as `--build-arg` options:

```sh
docker build -t bookedin --build-arg NEXT_PUBLIC_SITE_URL=http://localhost:3000 .
docker run --rm -p 3000:3000 --env-file .env bookedin
```

The example direct build renders an empty catalog unless Supabase build arguments are supplied.

## Hosted deployment

Configure environment variables separately for each deployment environment. Apply reviewed migrations before deploying dependent code. Never reuse production service-role credentials in previews. Use your host's Next.js support or the Docker image. `vercel.json` currently selects the Singapore region; scheduling is configured through `supabase/cron.sql`. Email claims and idempotency keys reduce duplicate processing.
