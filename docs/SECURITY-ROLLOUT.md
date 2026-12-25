# Security and reliability rollout

The BookedIn production database already has these migrations. When setting up another environment with an older BookedIn deployment, apply the migrations in this order.

1. Apply `20261225152713_restrict_anonymous_review_fields.sql` to restrict anonymous access to review reports before the app changes.
2. Apply `20261225153949_limit_booking_requests.sql`, `20261225153952_guard_email_outbox_claims.sql`, and `20261225153955_prepare_business_photo_uploads.sql` before deploying the updated app.
3. Deploy the updated app. Verify the business review page, customer account, and admin moderation pages use the updated review queries.
4. Apply `20261225154037_restrict_authenticated_review_fields.sql` to close the remaining client access to private review fields.

Apply the analytics rate-limit migration before deploying the analytics route. Each minute the database accepts up to 30 events per source and 600 events in total. On Vercel the source uses a keyed hash of the platform-provided IP address. Other deployments fall back to the anonymous session ID. Recent counters are stored separately from analytics events and older counters are pruned when traffic resumes.

## Database regression checks

Use a fresh disposable PostgreSQL database. Apply `tests/sql_bootstrap.sql`, then apply the migrations in filename order, skipping `202610170009_background_extensions.sql` when running outside Supabase. Run `tests/sql_booking_verify.sql`, `node tests/concurrent-booking.mjs`, then the schedule, review privacy, booking limits, and photo and email SQL verification scripts in `tests/`. The concurrent test expects the disposable database on `127.0.0.1:55432` as `postgres`.

Run `tests/sql_product_event_rate_limit_verify.sql` to check the analytics limits, rejection behavior, and RPC permissions.
