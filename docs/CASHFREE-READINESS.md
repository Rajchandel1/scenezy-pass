# Cashfree readiness — 2026-12-17

Status: blocked for website submission with the current local configuration.

- Missing legal business name, registered address, support email and phone.
- Merchant policies remain drafts pending owner approval. Proposed timelines: acknowledge support within 2 business days; initiate eligible refunds within 5 business days of approval, with a further 5–10 business days for bank credit.
- APP_ORIGIN is not a public HTTPS origin. A deployed website has not been verified.
- Cashfree mode, app ID, secret and Supabase service-role key are missing. These are payment testing/activation requirements, separate from website application requirements.
- KYC, bank verification and Cashfree acceptance of the independent-organizer marketplace model remain unverified.

Fixed: homepage and event responses now include public links to all six existing policy pages. Previously the footer helper was unused.

Repeat the local configuration and footer checks with `node scripts/cashfree-readiness.mjs`. It prints no credential values and exits with code 1 while website configuration is incomplete. It cannot certify Cashfree approval.

The existing test suite passed 37 tests with one database integration test skipped. Database migration state, sandbox transactions, refunds, webhook delivery and deployed pages remain unverified. Do not enable live payments until those checks and business approval are complete.

The older PAYMENTS.md describes a disabled adapter and is outdated: the current Cashfree implementation is in lib/payments/index.mjs and migration 0005_cashfree_payments.sql. CASHFREE-CONFIG.md provides setup instructions; its original uploaded-snapshot verification note predates this local review.
