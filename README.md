# BookedIn

BookedIn is a service-booking marketplace for Jakarta, with an Indonesian interface. Customers discover businesses and request appointments; sellers manage services and schedules; admins review businesses and reported reviews.

Built with Next.js App Router, React, TypeScript, Tailwind CSS, Supabase (Auth, PostgreSQL, Storage), Leaflet/OpenStreetMap, and Resend.

## Quick start

Requires Node.js 24 and npm. A Supabase development project is needed for authentication and persistent data.

```sh
npm ci
cp .env.example .env.local
npm run dev
```

PowerShell: use `Copy-Item .env.example .env.local` for the copy step. Open [localhost:3000](http://localhost:3000).

Without Supabase configuration, the public pages render an empty catalog. To use accounts, businesses, or bookings, follow [database setup](docs/SETUP.md). Contributors use their own project credentials; no shared production credentials are required.

## Features and boundaries

- Business discovery, favorites, location pins, and reviews from completed bookings.
- Buyer, seller, and admin roles; new registrations always start as buyers.
- One business per seller, with admin approval before publication.
- Availability in Asia/Jakarta, 15-minute start increments, full-duration overlap protection, closures, and booking expiry.
- Transactional email through a retryable outbox.
- Optional demo fixtures, labeled in the catalog and restricted to designated buyers.

The current location validation targets Jakarta. Booking stays disabled until both server and database launch gates are enabled. Seller access is assigned by a trusted operator; signup does not grant it automatically. This is an early project, and a successful build alone does not establish production readiness.

## Configuration

Copy [.env.example](.env.example). See [setup and deployment](docs/SETUP.md) for where each value comes from, role assignment, migrations, email, Docker, and launch gates. Maps use OpenStreetMap and Nominatim; no Mapbox token is required.

## Development checks

```sh
npm test
npm run lint
npm run typecheck
npm run build
```

See [testing](docs/TESTING.md) for browser accessibility checks and disposable PostgreSQL verification. CI runs unit tests, lint, type checking, and a build without application secrets.

## Project layout

| Path | Purpose |
| --- | --- |
| `app/` | Routes, server actions, API endpoints, and global styles |
| `components/` | Shared client and presentation components |
| `lib/` | Scheduling, policies, role checks, data access, and integrations |
| `supabase/migrations/` | Ordered database schema, constraints, functions, and RLS |
| `supabase/cron.sql` | Optional scheduled expiry and email processing |
| `scripts/` | Opt-in development fixtures |
| `tests/` | Unit, browser, and SQL verification |

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request. Report vulnerabilities using [SECURITY.md](SECURITY.md). The [audit notes](docs/AUDIT.md) describe the review scope and remaining limitations.

## License

[MIT](LICENSE). Third-party dependencies, map data, and external photos retain their respective licenses and terms.
