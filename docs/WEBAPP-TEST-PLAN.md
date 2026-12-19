# Scenezy webapp test plan

## Commands and scope

```powershell
npm.cmd test
npm.cmd run build
npm.cmd run test:smoke
```

Or run `npm.cmd run test:release` for all three in sequence. `npm test` runs local tests without making real payments or modifying the database. API/payment tests execute the application source with mocked service boundaries; passing them does not prove SQL permissions, actual OAuth, bank settlement or browser rendering. Production smoke starts and stops its own local production server and tests real HTTP routes without logging in or writing records.

The existing database integration test is opt-in (`$env:RUN_DB_TESTS='1'; npm.cmd test`). Use a dedicated staging database. It exercises migration 0003 and transactionally rolls back its fixtures; it is not a full test of migrations 0004/0005 or concurrency across independent transactions. Do not interpret its default skipped result as a pass.

## Automated coverage

| Area | Automated cases | Source |
|---|---|---|
| Login/session | Safe callback destinations, missing/failed code, return cookie cleanup, logout, disabled user, exact verified admin whitelist | auth-callback, admin-access, api-routes |
| Public discovery | Category/city/search/price filters, future live catalog query, unavailable event, catalog/session failures, no fictional live records | discovery, customer-data, api-routes |
| Saved events | Save/remove ownership, optimistic updates, account isolation, guest migration, rapid toggles, offline retry, rollback, storage failure | saved-store, api-routes |
| Profile | Authenticated profile RPC argument mapping, disabled/anonymous access | api-routes |
| Booking | Tier/quantity/idempotency validation, free booking routing, reserve/confirm/cancel RPC mapping, anonymous denial | booking-validation, api-routes |
| Tickets | Private ticket response, QR encoding boundary, individual ticket issuance/idempotency/check-in in opt-in SQL test | api-routes, booking-db |
| Transfers | Offer, accept and revoke argument mapping, anonymous denial | api-routes |
| Organizer | Workspace gate, owner-scoped manage query, live event composer, future date, tier validation, server conversion | api-routes, organizer-create-event, event-validation |
| Staff | Invitation, acceptance, decline, revocation routing; role/identifier guards | api-routes |
| Admission | Manual scan reference validation; camera event/HTTPS/support/permission guards, successful scan callback and stream cleanup | api-routes, gate-scanner |
| Admin | Workspace authorization, unavailable/retry UI, moderation/category routing, whitelist changed denial | admin-bootstrap, api-routes |
| Checkout | Phone/consent, authenticated user, hosted SDK options, paid redirect, SDK error, provider order identity/amount/currency/expiry guards, idempotency | checkout-ui, payment-integration |
| Payment verification | HMAC and raw payload integrity, invalid webhook rejection, independent provider query, unpaid states, replayed terminal reconciliation, sandbox separation | payment-integration |
| Refund | Admin authorization, eligible-state guard, provider amount/refund ID comparison, idempotency, pending/failed/success ledger updates | api-routes, payment-integration |
| Payment status UI | Confirmed, sandbox, pending, failed/unpaid, refund required/pending/completed, unknown status, unauthorized, offline retry | checkout-ui |
| Legal | All six public documents, footer links, unknown path handling, digital delivery and refund method text | public-pages |
| Security/reliability | Origin/content-type/body validation, database error mapping, private cache headers, camera security header, environment-separated builds | api-routes, api-client, build-output |
| Built server | Public/customer/organizer/admin shells, legal routes, static assets via build, headers, malformed JSON, origin denial, disabled payment endpoints, OAuth failure redirect | production-smoke |

## Browser and staging acceptance cases

All cases below are **not executed by the local Node test suite**. Record pass/fail, browser, account, reference IDs and evidence when executing. Use customer A/B, organizer A/B, invited staff and an allowlisted admin. Create a future approved event with free and paid tiers plus a pending, cancelled, sold-out and past event. Use staging credentials and sandbox payments only.

| ID | Steps | Expected result |
|---|---|---|
| AUTH-01 | Sign in using Google from customer, partner and admin entry points | Correct portal, verified session, no redirect loop |
| AUTH-02 | Start login from an event; finish and reload | Returns to the intended event; session persists |
| AUTH-03 | Cancel Google consent; use invalid/expired callback code | Recoverable error; no fabricated login |
| AUTH-04 | Expire session, sign out, then press browser Back | Private API data remains inaccessible; no account leakage |
| AUTH-05 | Disable account; change admin allowlist | Disabled/stale privileged access is rejected |
| DISC-01 | Open home as guest with live, pending, cancelled and past fixtures | Only bookable public listings appear |
| DISC-02 | Combine search, city, category and price filters; clear them | Correct matching list and empty states |
| DISC-03 | Open an event directly, reload, then open removed/invalid event | Correct live details or useful unavailable state |
| DISC-04 | Disconnect network during catalog/account loading; reconnect | Useful retry; public listing survives account-only errors |
| SAVE-01 | Save as guest, reload, sign in, then save/remove | Immediate state, persistence and guest migration |
| SAVE-02 | Rapid save/remove while offline; reconnect | Latest intended state synchronizes once |
| SAVE-03 | Switch from customer A to B | A's saved/private records never appear for B |
| PROFILE-01 | Change permitted profile fields and reload | Values persist; invalid fields show errors |
| BOOK-01 | Book 1 and then multiple free tickets | One booking and one unique pass per attendee |
| BOOK-02 | Double-click booking/retry same request | Same booking; no duplicate tickets |
| BOOK-03 | Submit zero, negative, fractional, >10 and malformed quantities | Rejected; inventory unchanged |
| BOOK-04 | Compete for the last ticket from two sessions | Capacity never exceeded; loser gets useful error |
| BOOK-05 | Retry same idempotency key with changed quantity/tier | No unintended extra booking |
| BOOK-06 | Let hold expire, cancel it, and reserve again | Expired inventory releases; active payment hold is protected |
| BOOK-07 | Attempt paid tier through free-confirm endpoints | No paid ticket without verified payment |
| PASS-01 | Open My Passes, individual QR/details and booking history | Accurate event, quantity, holder and status |
| PASS-02 | Attempt customer B's booking/ticket via direct API and SQL client | RLS and ownership prevent access |
| XFER-01 | Transfer one unchecked-in pass to correct recipient | Only that ticket changes holder; prior QR is invalidated as designed |
| XFER-02 | Accept as wrong recipient; use expired/revoked secret | No ownership change |
| XFER-03 | Race transfer acceptance and gate scan | One consistent result; no duplicate entry |
| XFER-04 | Sender revokes an outstanding transfer | Offer unusable; ticket state recovers correctly |
| ORG-01 | New account creates organizer workspace | One persistent workspace; no duplicate on retry |
| ORG-02 | Create future event with several free/paid tiers | Correct stored date/time, INR price and capacities |
| ORG-03 | Create with past date, empty venue, duplicate tier or invalid capacity | Useful validation; no partial event |
| ORG-04 | Submit event, approve/reject as admin, refresh organizer/customer | Moderation status and visibility stay consistent |
| ORG-05 | Organizer A opens/manages/scans organizer B's event | Denied by database authorization |
| ORG-06 | Review attendee list, search and CSV export | Correct authorized rows, safe spreadsheet content, no other event data |
| STAFF-01 | Invite staff, accept from matching account | Staff sees only assigned events and permitted gate tools |
| STAFF-02 | Wrong account accepts invitation; decline or revoke | Wrong account denied; declined/revoked access removed |
| STAFF-03 | Reuse invitation or revoke while session remains open | No duplicate membership or stale scan privileges |
| GATE-01 | Scan valid individual ticket manually and with phone camera | Single entry confirmed for selected event |
| GATE-02 | Rescan, use random UUID or wrong-event QR | Denied without changing valid unrelated passes |
| GATE-03 | Deny permission; use unsupported browser or no camera | Manual entry remains available |
| GATE-04 | Switch event, navigate away, hide tab or stop scanning | Camera tracks stop; no unintended background capture |
| ADMIN-01 | Customer/non-allowlisted organizer opens admin URL and APIs | Access gate and HTTP denial; no privileged data |
| ADMIN-02 | Approve/reject event; add/delete/assign categories | Correct persistence and audit; invalid transitions rejected |
| ADMIN-03 | Simulate workspace request failure and retry | Branded error state; successful retry restores data |
| PAY-01 | Missing merchant/payment configuration | Payment unavailable; free booking remains usable |
| PAY-02 | Complete sandbox checkout successfully | Correct INR total and verified sandbox state; no valid admission pass |
| PAY-03 | Cancel/fail checkout; close tab; lose network after debit | No false success; recover through existing status, no forced duplicate payment |
| PAY-04 | Deliver duplicate signed webhook; spoof payload/signature | Duplicate has no extra fulfilment; forged request rejected |
| PAY-05 | Drop webhook; request status; deliver delayed success after hold expiry | Reconciliation finds payment; expired booking follows refund workflow |
| PAY-06 | Change browser amount/booking/user; mismatch provider amount/currency | No unauthorized ticket issuance |
| PAY-07 | Refund eligible unfulfilled booking; repeat request; poll pending result | Single refund, original amount and accurate terminal state |
| PAY-08 | Refund as customer or refund fulfilled booking through unfulfilled endpoint | Denied |
| PAY-09 | Verify approved production settings in isolated prelaunch review | Live acceptance stays off until approval and fulfilment/refund checks complete |
| LEGAL-01 | Follow all footer/profile/checkout policy links as guest | Readable public documents and working support links |
| LEGAL-02 | Compare legal name/address/policies against client's actual operations | Client-approved truthful details; no draft claims at submission |
| UI-01 | Test 390/768/1440 widths, zoom, long event names and empty lists | No blocked controls, clipped content or horizontal overflow |
| UI-02 | Keyboard-only navigation, focus, dialog close, labels and screen-reader statuses | All critical flows accessible |
| UI-03 | Chrome/Edge/Safari/Android/iOS, slow network and back/reload | Supported core flows work; camera falls back where needed |
| EXTRA-01 | Open notifications, rewards/referrals, squad/planner, marketing and other visible tools | Real data or honest unavailable state; no fake successful action |
| SEC-01 | Cross-user SQL/RPC attempts to edit role, amount, inventory or approval | RLS/function permissions deny escalation |
| SEC-02 | Concurrent reserve/confirm/scan/transfer across independent transactions | No overselling, deadlock-induced corruption or double use |
| OPS-01 | Verify migration journal, staging backups, logs and runtime environment | Required migrations applied; secrets absent from browser/log output |
| OPS-02 | Verify live hostname, TLS, APP_ORIGIN and Supabase callback allowlist | Same-origin requests and real sign-in work on deployment hostname |

Passing local tests/build makes an artifact testable for deployment. Completion of these staging/browser cases is required before claiming every feature has been verified.
