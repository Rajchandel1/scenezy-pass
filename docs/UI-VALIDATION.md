# V10 validation

- Original V2 archive preserved in `reference/scenezy-v2-original/`.
- All 5 inherited unit tests passed (admin email authorization and disabled payment adapter).
- Classic browser script syntax checked with `node --input-type=commonjs --check`.
- Dashboard HTML documents exercised in Chromium at 390, 768, 1440 pixels using inline copies of the real assets and a mocked fetch implementation. Navigation in the original customer, organizer and admin interfaces loaded with no uncaught JavaScript errors and no document-level horizontal overflow at the tested widths. Tested opening notifications, navigating profile and pass, opening individual pass detail, opening an organizer event and selecting scan event. The mock did not make any live bookings. Web fonts were unavailable in this environment; screenshot parity is not asserted.
- Browser tests did not validate every original feature, nor the new Partner landing page through Next.js.
- Next.js dependencies and PostgreSQL runtime are not present in the test environment. Live SQL, OAuth, security and production build verification are pending.
