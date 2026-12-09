# V9 UI restoration — partial migration

V4 is the visual reference; V8 is the backend reference. Original V4 is retained unchanged under reference/scenezy-v4. Open its index.html independently for the original demo, not as the production app.

Implemented: native React customer discovery, category cards, poster artwork styles, campaign rail, profile, navigation, original logo and icon paths, physical pass styling; partner/admin original stylesheet and shell restoration, live event overview and existing management and scanner workflows. The partner and admin entry pages retain V8 portal behavior. No demo bookings are imported into the database. The live application only displays events published in Supabase.

Not complete: exact screenshot parity, original carousel looping, full checkout and feature-sheet layout parity, developer studio, advanced organizer/admin modules, rewards/referrals, team and staff workflows, notifications, finance and reports, camera scanning, and all remaining V4 prototype functions. Payment remains disabled by design. Do not deploy as a finished production system.

Validation: five inherited unit tests passed, JSX parse diagnostics checked using TypeScript parser. No installed Next.js dependencies, browser screenshots, live Supabase or OAuth test in this environment. No claim of pixel-perfect migration.

Upgrade: copy your existing .env.local from V8, npm install, npm run db:migrate, npm test, npm run dev -- --port 3000. Existing Drizzle migrations unchanged; migration should skip recorded entries and synchronize admins. Do not reset or recreate the database. Ensure port 3000 is free and APP_ORIGIN matches actual port.
