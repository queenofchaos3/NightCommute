# NightCommute build status

## Routing, dashboards, and message delivery update

- The traveller navigation now contains journey tools and plain-language alerts. Practice runs live within Journey monitor. The separate admin dashboard requires an administrator role in MongoDB and displays aggregate counts and service health.
- Route estimates now use mode-specific routes. Running OSRM smoke tests between the Bengaluru stops returned 1.74 km walking, 1.82 km cycling, and 2.08 km driving. The plan also links to Google Maps using the selected coordinates and mode.
- Added local SMS drafts and SMS QR codes for handset delivery, email code verification, optional Twilio Verify and SMS delivery, and an intentional test-message action. This workspace has no provider credentials. Carrier delivery, inbox delivery, and phone QR scanning remain unverified.
- The production build and all seven automated tests passed after the update. The integration test now checks role-based admin access, route input validation, and rejection of an unverified real test message.

## Implemented

- React workspace with 13 views, a Leaflet route map, foreground GPS tracking, and an interactive ten-scenario Bengaluru simulator.
- Express and MongoDB authentication, owned contacts and journeys, location history, alert acknowledgements, and revocable expiring links.
- Socket.IO location updates, segment-based deviation monitoring, GPS accuracy handling, traveller warnings, detour confirmation, mandatory escalation, safe arrival, and SOS.
- Simulated email and SMS previews and optional SMTP delivery to verified, consenting contacts.
- Reproducible training, generated synthetic CSV, joblib models, evaluation JSON and four PNG charts. FastAPI serves predictions and metrics. Express continues rule monitoring when FastAPI is unavailable.
- PWA manifest, generated icons, production service worker and academic documentation.

## Observed verification

- Node 22, Python 3.14 and local MongoDB 9.0 used on Windows.
- Frontend production build passed. Vite reported a large JavaScript bundle.
- Final verification passed 7 of 7 tests, including the MongoDB, Socket.IO and FastAPI demo integration. A prior rerun timed out waiting for ML startup. The successful run followed improved startup diagnostics and a longer readiness window.
- npm install reported zero advisories after updating Mongoose, Nodemailer, Zod and the WebSocket dependency.
- Model accuracy on held-out synthetic trips was 76.39% Random Forest, 48.67% threshold baseline and 75.36% Isolation Forest.
- A smoke test through the running Vite proxy verified seeded login, MongoDB and ML availability, 89 route points from FOSSGIS OSRM for the Bengaluru endpoints, a Nominatim result for Bengaluru, and retrieval of the 6,600-window evaluation.

## Unverified and limitations

- The browser connector was unavailable and native Chrome automation timed out. Visual walkthrough, browser console checks, live device GPS and PWA installation remain unverified.
- External geocoding and routing depend on provider availability. The bundled Bengaluru route works without those providers.
- SMTP delivery requires credentials and recipient verification. No real notification was sent in testing. SMS remains simulated.
- Location tracking depends on the browser remaining active. The models use synthetic scenarios, and thresholds have no real-world safety validation.
