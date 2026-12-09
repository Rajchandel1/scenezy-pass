SCENEZY V4 / ORIGINAL NAVIGATION & PASSES RESTORED

Extract the entire ZIP and open the scenezy-v4 folder with VS Code Live Server, or run:
  python -m http.server 8000
Open http://localhost:8000/index.html.

Entry points:
  index.html       Customer dashboard
  organizer.html   Organizer dashboard
  admin.html       Admin dashboard
  developer.html   Developer studio

V4 changes:
- Restored the V2 perforated physical-pass design, with quantity badge and original typography.
- Individual QR codes are shown in booking details; the booking reference QR on the original card is a demo preview, not an entry code.
- Extended pages are routed into the center of the existing role dashboard. The original header, bottom navigation and existing desktop sidebar stay in place.
- Event details, pass details, user support/privacy, organizer tools and admin control pages use this shared shell. Event buy bar stays immediately above the bottom navigation.
- Organizer demo account selector moved from header to Team; Manage opens a new tab using the original organizer dashboard shell.
- Existing V3 customer Ahmedabad restriction, approval workflow and developer dashboard retained.

Implementation: dashboard-shell.js hosts features.html as an inline content-only view; the parent owns navigation. Query parameters permit direct links and browser history. Keep all files together and use a local HTTP server rather than file://.

All data is browser-local and simulated. No real authentication, payments or production ticket verification. Original seed data and existing demo storage remain compatible.

Validation: JavaScript syntax checks (including inline scripts), HTML reference checks and archive integrity checks. Browser navigation was blocked by the execution environment; visual and interactive end-to-end testing must be done in your local browser.
