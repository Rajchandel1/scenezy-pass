# Scenezy Pass — Cashfree activation

## What was wrong

The latest repository snapshot contained the original disabled payment provider and an explicit paid-ticket checkout block in public/original-ui/event.js. The earlier integration was not present in this branch. This patch targets the actual event details interface, customer booking interface and current database migration sequence.

## Changes visible immediately after applying and restarting

- Public legal footer on the homepage and event details pages.
- Legal information links inside the customer profile.
- Six independently accessible public information pages.
- Paid-ticket checkout fields, mobile number, policy consent and payment summary.
- Payment-status page with success, pending, failure and refund states.

## Public pages

/about-us

/privacy-policy

/terms-and-conditions

/refund-policy

/shipping-policy

/contact-us

## Merchant details

Configure these variables in your existing private application settings or hosting dashboard. Do not put actual secrets in this Markdown document.

MERCHANT_LEGAL_NAME=

MERCHANT_SUPPORT_EMAIL=

MERCHANT_SUPPORT_PHONE=

MERCHANT_REGISTERED_ADDRESS=

MERCHANT_POLICIES_APPROVED=false

The business owner must review and approve the policies and service timelines. Real merchant identity, registered address and working contact details must be published before applying for website approval.

## Payment settings

APP_ORIGIN=https://YOUR-REAL-DOMAIN

CASHFREE_MODE=sandbox

CASHFREE_APP_ID=

CASHFREE_SECRET_KEY=

SUPABASE_SERVICE_ROLE_KEY=

CASHFREE_LIVE_ENABLED=false

CASHFREE_BUSINESS_MODEL_APPROVED=false

The existing NEXT_PUBLIC_SUPABASE_URL remains required.

This Markdown file is documentation only. It does not load credentials automatically. No protected configuration files are created or modified.

## Database migration

This repository already has migrations 0003_booking_details and 0004_staff_categories. The new Cashfree migration is therefore 0005_cashfree_payments. Do not rename or overwrite the existing migrations.

Run the existing project database migration command against a staging database, followed by the test suite and production build. Restart the development server to load the new routes and configuration.

## Cashfree dashboard

Obtain sandbox credentials and configure the verified website domain. Add the payment-success webhook:

https://YOUR-REAL-DOMAIN/api/payments/webhook

The return page is:

https://YOUR-REAL-DOMAIN/payment/return

## Testing

Test free booking, paid checkout, user authentication, payment failure, pending payment, webhook authentication, duplicate webhook delivery, expired reservations, refund-required records and mobile layouts. Sandbox payments deliberately do not create valid admission passes.

## Important production blockers

Scenezy is an event marketplace with independent organizers. Disclose this model during Cashfree onboarding and confirm whether payment aggregation or split settlement requires an additional approved product. Organizer payouts are not implemented here.

The refund-unfulfilled API is restricted to authorized admins. Dedicated finance-admin UI, automated reconciliation scheduling, event-wide refund processing, invoice generation and confirmed-ticket cancellation require further implementation or verified manual operating procedures.

Do not enable production acceptance until refund operations, missed-webhook reconciliation, payment-order expiry behavior and production ticket fulfilment have been verified. Keep a separate sandbox deployment and database. Approval cannot be guaranteed by code changes alone.

## Production activation

Only after approval and successful integration testing:

CASHFREE_MODE=production

CASHFREE_LIVE_ENABLED=true

CASHFREE_BUSINESS_MODEL_APPROVED=true

MERCHANT_POLICIES_APPROVED=true

Use approved production credentials and an HTTPS domain.

## Official Cashfree references

https://www.cashfree.com/devstudio/preview/pg/web/checkout

https://www.cashfree.com/devstudio/preview/pg/tools/webhookVerification

https://www.cashfree.com/tnc/

https://www.cashfree.com/blog/test-cases-for-payment-gateway/

## Verification limitation

The source changes were prepared from the uploaded repository snapshot. They have not been applied to your local working tree, deployed, or tested against your Cashfree account. Paid checkout correctly remains disabled until valid configuration is supplied; the legal pages and checkout summary do not depend on Cashfree credentials to be visible.
