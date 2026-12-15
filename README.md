# Scenezy V10 — Original UI integration

This version uses the supplied `Scenezy-V2-Original-UI.zip` as the UI source, **not** the simplified V9 React screens. It retains the original full-page HTML/CSS, artwork, responsive navigation, sheets, notifications, profile, ticket and dashboard layouts. Core supported actions call the existing Next.js API and Supabase-backed database. The Partner marketing page is a new native React page. Payment remains disabled.

## Start on your existing Supabase project (Windows PowerShell)

1. Stop the old development server. Extract the V10 folder. Copy the existing `.env.local` into the new project root (not into `app` or `scripts`).
2. Run these commands from the folder containing `package.json`:

```powershell
npm install
npm run db:migrate
npm test
npm run dev -- --port 3000
```

Development uses `.next-dev`; production builds and `npm start` use `.next`. This keeps a production build from overwriting a running development server's generated files. Restart an existing development server once after updating this configuration.

Event cards open `/events/[id]` with live tier availability, quantity selection and a booking summary. Migration `0003_booking_details.sql` adds atomic, idempotent free booking and returns one private QR ticket per attendee in My Passes. Paid tiers display their prices; payment confirmation and paid ticket issuance remain disabled until a payment provider is connected. The organizer's existing check-in API validates the ticket code against the event and rejects duplicate scans.

Saved events update immediately and persist in account-scoped local storage. A background queue syncs the latest desired state, retries connection failures on focus/online, and rolls back permanent rejections. Guest saves transfer to the account after sign-in. No ticket codes or auth tokens are stored in this favorites cache.

The transaction-only database test can be run with `$env:RUN_DB_TESTS='1'; node --test scripts/booking-db.test.mjs`. It rolls back all test users, events, bookings, tickets and check-ins.

Do not delete or reset your existing Supabase database. The first two Drizzle migrations are unchanged. `0002_original_ui.sql` adds profile fields and authorized workspace/ticket queries; the migration command also syncs the admin whitelist.

`DATABASE_URL` must use Supabase Session Pooler port 5432 or a direct connection. `APP_ORIGIN=http://localhost:3000` should match the actual browser origin. The Google provider client ID and secret stay in Supabase Auth. Register the three portal callback URLs described in `.env.example` / `docs/V9-README.md`. The older Google token exchange error is a separate provider configuration issue; this UI update cannot resolve it without the provider's actual error.

## Routes

- `/` — original customer interface, notifications through the original bell icon, authentication via the profile sheet, saved events, profile editing, booking and individual QR passes.
- `/partner` — new Scenezy Partner marketing page, in the original brand style.
- `/partner/dashboard` — original organizer Studio layout; self-service organization onboarding, event creation with multiple tiers, event list, booking summaries, manual QR verification and CSV export.
- `/admin` — restricted admin entry page.
- `/admin/dashboard` — original Control dashboard layout; whitelist-protected event moderation, record views and audit log.

## Architecture and deliberate differences from the original prototype

The three original dashboard documents are returned directly by Next.js route handlers (`app/route.js`, `app/partner/dashboard/route.js`, `app/admin/dashboard/route.js`) rather than approximated with a React rewrite. The client scripts in `public/original-ui` are adapted from the original scripts. This is an HTML/JavaScript compatibility integration, not a complete native React component conversion. The original visual assets and styles are reused. The public dashboard shells do not embed private records; authenticated data is fetched from guarded APIs. The original localStorage demo is not the live source of booking or identity data. Legacy sample content is removed/hidden in live views. Event cards and metrics naturally change with real data. The old local demo role switch is removed. No paid ticket can be issued by the disabled payment adapter.

`reference/scenezy-v2-original/` contains the complete byte-for-byte original upload, including the original prototype interactions. To compare the standalone prototype, run `python -m http.server 8000` from that directory. It uses simulated records and is not for production. The previous React page files are archived under `reference/v9-react-pages/`.

## What remains unconnected

The original extended local demo module is **not fully migrated** to live APIs. Staff invitations and gate staff RBAC, camera scanner, editing existing event details, full rewards/referrals, squad and weekend planner, support tickets, organizer verification, platform category/campaign CMS, refunds/settlements, and time-series charts are still incomplete. Some original admin controls are read-only or show a clear unavailable message. Notifications currently reflect real reservations and upcoming passes, not a push-notification service. All database snapshots have bounded lists (100 rows); pagination is still required for large deployments.

## Verification

Five existing Node tests and classic JavaScript syntax checks pass. Chromium rendered all three restored dashboard documents at 390, 768 and 1440 px using mocked API data; notification, profile, pass, organizer event detail and scan selector checks passed. This is not a test of live Supabase, OAuth, SQL migration, actual QR redemption, Next.js routing/build, or full feature parity. See `docs/UI-VALIDATION.md` for details. Do not consider this a production release until real integration tests and authorization tests pass.
