# Release acceptance checklist

Required staging tests (not executed here):
- Fresh migration on Supabase; login Google OAuth; callback rejects bad code; refresh expired session; logout; verify account disabling.
- Anonymous select only live events; customer cannot edit roles, insert bookings, change amounts, approve events or read another user's booking/ticket. Organizer A cannot scan Organizer B event. Admin-only approval.
- Parallel reservations against a capacity-one tier: at most one active hold. Retry same idempotency key yields same booking, changed quantity rejects. Expired hold does not consume capacity. Race free confirmation against expiry/new reservation; capacity never exceeded. Free confirmation twice creates only one set of tickets. Paid confirmation denied.
- Transfer to verified recipient, wrong recipient denied, old QR rejected after acceptance, concurrent scan/accept serialized, double scan rejected, expired offer releases block, sender cancellation works.
- Cross-origin mutations rejected. Check private responses aren't cached. Inspect dependency audit and Supabase security advisor. Load test RPC contention and public discovery. Test mobile widths, keyboard, screen reader and supported browsers.
- Configure production backups, PITR where appropriate, monitoring/alerts, rate limiting at ingress and database abuse controls, incident response, CI and staging deployments. Enforce privileged MFA; restrict production role changes.

Remaining product work: original V4 UI parity and full feature migration; organizer onboarding/verification and staff roles, attendee search/export and camera scanner, editing/cancellation policy, refund and settlement workflows, coupons, referrals/rewards, squads, waitlists, reserved seating, CMS/developer studio, notifications/email, event media storage policies, SEO detail routes, pagination, reporting, payment provider and full integration tests. This version uses static QR codes and manually shared transfer codes. No production capacity or uptime claim is made.

V8 update: portal onboarding and admin allowlist replace manual role assignment. See root README for current acceptance tests.
