# Repository audit notes

Review date: 2026-12-16.

## Scope

Repository configuration, tracked-file hygiene, environment references, auth redirects, server-action authorization, Supabase role/RLS migrations, email processing, fixture scripts, and contributor setup were reviewed. This is a repository maintenance review, not an independent penetration test or a guarantee that all defects have been found.

## Changes

- Replaced deployment-specific README instructions with contributor setup and separate deployment/testing guides.
- Documented every application environment variable and optional fixture configuration without publishing credentials.
- Corrected role bootstrap SQL: the RBAC migration requires setting `role`, not only `is_admin`.
- Included the RBAC migration in setup instructions and documented trusted seller provisioning.
- Removed unused Mapbox Docker configuration; the map implementation uses Leaflet/OpenStreetMap.
- Excluded generated preview account credentials from Docker build context, as well as Git.
- Required explicit disposable-project opt-in for seed scripts that reset accounts and mutate fixtures.
- Centralized safe auth destination validation to reject backslashes and control characters that could normalize into external redirects.
- Added runtime validation for booking status actions instead of relying only on TypeScript unions.
- Removed a personal display name from shared fixtures and the Windows-specific browser default.
- Added contributor/security guidance, an MIT license, issue/PR templates, and CI checks.

## Remaining verification and limitations

- Hosted database migrations, RLS, Storage, SMTP, cron, and full authenticated journeys require an isolated Supabase project; routine unit/build checks cannot prove those integrations.
- Demo fixture scripts can reset accounts, rewrite businesses, and temporarily open a database gate. Opt-in does not verify that the target is disposable; inspect the target project before running.
- Anonymous analytics accepts same-origin events but has no durable application rate limit. Plan ingress abuse controls before a public launch.
- Public catalog data is cached for up to 30 seconds; booking allocation must continue to rely on database constraints rather than displayed availability.
- Public map/search services and external demo photos remain external dependencies.
- Ignored local credentials remain private workspace files. This review does not establish that Git history has never contained secrets; rotate any credential known to have been published.
- `npm audit --omit=dev --audit-level=high` reported zero production dependency vulnerabilities at review time. This is registry evidence at a point in time, not a guarantee against undisclosed vulnerabilities.

## Verification results

- 14 unit tests passed, including redirect regression coverage.
- ESLint, TypeScript checking, and the production build passed locally.
- Tracked files contained no matches for the reviewed provider-token/private-key patterns and no filled environment or generated credential files.
- The 70 reachable commits were checked for exact current local service-role, Resend, and cron-secret values; no matches were found. This targeted check does not detect every historical or rotated secret.
- Hosted Supabase integration, live email, browser checks, and disposable SQL verification were not run as part of this review.
