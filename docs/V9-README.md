# Scenezy V9 — V4 UI restoration (partial)

Read [V9 UI migration notes](docs/V9-UI-MIGRATION.md) before use. Original V8 setup notes follow.

# Scenezy V8 — Customer, Partner and Admin

Next.js App Router, Supabase Auth/PostgreSQL, Drizzle SQL migrations. Payment remains disabled and independent. This is a development release, not a production-certified platform.

## Setup (Node 22+)

1. Create a Supabase project. Copy `.env.example` to `.env.local` (`Copy-Item .env.example .env.local` in PowerShell).
2. Fill the public URL and publishable key, server-only DATABASE_URL (direct or session pooler, port 5432, URL-encoded password), APP_ORIGIN, and ADMIN_EMAILS (comma-separated verified emails). Never expose database credentials.
3. Enable Google in Supabase Auth and configure its Google Cloud OAuth client credentials. In Google Cloud use the Supabase provider callback URL. In Supabase Auth URL Configuration set Site URL to APP_ORIGIN and allow these exact redirect URLs (replace origin for production):
   - `http://localhost:3000/auth/callback?portal=customer`
   - `http://localhost:3000/auth/callback?portal=partner`
   - `http://localhost:3000/auth/callback?portal=admin`
   Restrict enabled auth providers to your intended providers.
4. `npm install`
5. `npm run db:migrate` (applies pending SQL migrations and synchronizes the admin allowlist in the database)
6. `npm test` then `npm run dev`. Visit http://localhost:3000.
7. Before deployment run `npm run build` and the live acceptance tests below.

## Portals

- `/`: customer discovery, Google sign-in, saved events, booking, passes and transfers.
- `/partner`: public landing page. Continue to dashboard, sign in with Google and enter business name once. An organization with the authenticated owner is created idempotently; subsequent logins use the same account. Events require admin approval before publishing.
- `/admin`: restricted landing/login. The verified email must be listed in ADMIN_EMAILS and in the private database whitelist. There is no manual role assignment. Existing customer/partner accounts can be administrators if explicitly listed.
- Customers and partners can both book tickets. Partner event management is scoped to their own events. Admin can review all events. The existing role column is legacy data and no longer grants permissions.

## Admin changes

Update ADMIN_EMAILS in your deployment and local migration environment and run `npm run db:sync-admins` immediately (or `npm run db:migrate`). Deploy/restart with the same list. The private database list is authoritative for direct Supabase RPC/RLS requests; merely changing the environment without synchronizing the database DOES NOT revoke direct database API permissions. Empty list removes all administrators. Keep migration credentials in trusted admin/CI environments only. Do not share them with application users. For production, avoid supplying DATABASE_URL to the application runtime where possible.

## Migrations

`npm run db:migrate` applies journaled migrations. V7 upgrades use 0001_portals; 0000 is unchanged. V6 databases without a Drizzle baseline are rejected to prevent destructive replay. Use a fresh database or arrange a reviewed baseline. `npm run db:generate -- --name=feature` creates a custom SQL migration; RLS and stored procedures remain SQL-first. `npm run db:studio` is a trusted local database tool, not a public admin interface. No db:push or automatic schema diff is supported.

## Acceptance tests (live Supabase required)

- Customer A logs in; cannot call approve/create/scan or see another person's private records.
- A visits Partner, completes business name; repeated onboarding produces one organization; A can still book through customer portal.
- Partner B creates an event; A cannot manage or scan B's event. Pending event is not publicly visible.
- Whitelisted verified admin logs in and approves event. Unlisted user gets denied. Remove admin email, sync database and verify direct approve RPC and admin API deny access.
- Free booking, reservation expiry, concurrent inventory reservations, transfer, old QR invalidation and duplicate check-in all need integration testing.
- Paid checkout fails closed until real payment module is added.

## Limitations

Single-owner organizations; team memberships and staff roles are not implemented. The existing V7 booking model reserves one ticket tier at a time, supports manually entered QR codes and lacks live payments. The V4 reference is not a fully migrated UI. No live database/OAuth credentials were available during packaging; SQL execution, browser flow, concurrency and Next.js build are unverified. Local tests cover email whitelist matching and disabled payments only. Additional security review, rate limits, MFA and load testing are required before launch.
