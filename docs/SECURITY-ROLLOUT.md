# Security and reliability rollout

The BookedIn production database already has these migrations. When setting up another environment with an older BookedIn deployment, apply the migrations in this order.

1. Apply `20261225152713_restrict_anonymous_review_fields.sql` to restrict anonymous access to review reports before the app changes.
2. Apply `20261225153949_limit_booking_requests.sql`, `20261225153952_guard_email_outbox_claims.sql`, and `20261225153955_prepare_business_photo_uploads.sql` before deploying the updated app.
3. Deploy the updated app. Verify the business review page, customer account, and admin moderation pages use the updated review queries.
4. Apply `20261225154037_restrict_authenticated_review_fields.sql` to close the remaining client access to private review fields.

Apply the analytics rate-limit migration before deploying the analytics route. Each minute the database accepts up to 30 events per source and 600 events in total. On Vercel the source uses a keyed hash of the platform-provided IP address. Other deployments fall back to the anonymous session ID. Recent counters are stored separately from analytics events and older counters are pruned when traffic resumes.

## Production operator handoff

1. A maintainer creates a dedicated account with the operator's verified email. Keep its buyer role while the operator signs in and enrolls and verifies their own authenticator at `/auth/mfa`.
2. Confirm the account ID and a verified TOTP factor in Supabase. Promote that account to `admin` through trusted database administration. Have the operator start a fresh session, verify TOTP, and confirm access to the admin dashboard and a controlled moderation action.
3. Set `platform_settings.admin_mfa_required` to true. Check that an admin session without TOTP is sent to verification, and repeat the authorized operator check. Then demote the preview admin to buyer and revoke its sessions using trusted Auth administration. Keep separately verified access to the Supabase project so the maintainer can recover an operator account.

Preview seed scripts require `BOOKEDIN_ALLOW_PREVIEW_SEED=true` and `BOOKEDIN_PREVIEW_PROJECT_REF` matching the Supabase URL. Use the Preview project's own keys.

## Booking, media, and notifications

The production legacy ledger repair in `supabase/reconcile-production-ledger.sql` verifies old migration fingerprints, checks the already deployed role objects, and saves and verifies a copy of the ledger before correcting recorded versions. It is a one-time operation for the audited production history.

With the production booking gate closed, quarantine the eight unsent legacy demo messages by setting `quarantined_at` on those rows. Confirm they belong to demo bookings before updating them, and leave the production email schedule disabled. The worker skips quarantined rows.

Configure `BOOKING_EMAIL_MODE=preview`, the maintainer-controlled `BOOKING_EMAIL_TEST_INBOX`, `EMAIL_FROM`, `RESEND_API_KEY`, and `CRON_SECRET` only in Preview. Set the Preview endpoint and matching cron secret in Preview Vault, then apply `supabase/cron-email-preview.sql` there. Run a new test booking and verify the worker records delivery to the test inbox. Production mode also requires the application and database booking gates and is part of a separate go-live.

New photos stay in private Storage. The app checks listing status and photo references before issuing a 60-second signed URL. Seller uploads opportunistically remove up to 20 unreferenced private objects older than 24 hours. Existing approved URLs remain valid.

## Catalog and browser verification

Explore returns 24 listings per page after filtering and sorting on the server. Device and map-pin coordinates stay in the browser. An explicit location sort loads matching public cards in batches so the browser can rank the full result set privately.

With 60 identical seeded listings in local production builds, Explore HTML fell from 266,588 to 117,462 bytes and booking availability requests fell from two to one. The browser check verified filtered totals and navigation between pages. The production CSP was tested in Chromium with the map, registration form, and public business detail before enforcement.

## Database regression checks

Use a fresh disposable PostgreSQL database. Apply `tests/sql_bootstrap.sql`, then apply the migrations in filename order, skipping `202610170009_background_extensions.sql` when running outside Supabase. Run `tests/sql_booking_verify.sql`, `node tests/concurrent-booking.mjs`, then the schedule, review privacy, booking limits, and photo and email SQL verification scripts in `tests/`. The concurrent test expects the disposable database on `127.0.0.1:55432` as `postgres`.

Run `tests/sql_product_event_rate_limit_verify.sql` to check the analytics limits, rejection behavior, and RPC permissions.
