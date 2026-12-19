# Local verification — 2026-12-17

- `npm.cmd test`: 191 tests; 190 passed, 0 failed, 1 skipped.
- `npm.cmd run build`: passed compilation, type checks, page generation and build tracing.
- `npm.cmd run test:smoke`: 19 checks passed against a real local Next.js production server, including public pages, portal shells, policies, headers, origin/JSON rejection, payment fail-closed behaviour and OAuth error redirect.

Added 153 local automated cases covering HTTP authorization/request handling, RPC routing, OAuth callbacks, checkout and status UI, payment provider verification/refunds, legal pages and gate scanner behaviour. Provider/database dependencies are mocked in the API and payment source tests. The existing real database booking test remains skipped unless RUN_DB_TESTS=1 is explicitly configured against staging.

Fixed a regression discovered by a failing test: the global Permissions-Policy previously denied camera access, preventing the gate QR camera from working even with user permission. It now permits same-origin camera requests while microphone and geolocation remain disabled. The regression test and scanner behaviour tests pass.

No public deployment was made, as requested. This result confirms a successful local build and the stated checks, not full production readiness or Cashfree approval. Real Google consent, database/RLS/concurrency, Cashfree sandbox payments/refunds/webhooks, actual phone-camera hardware and responsive browser acceptance cases remain unexecuted. Use WEBAPP-TEST-PLAN.md for those cases and record evidence there when run.
