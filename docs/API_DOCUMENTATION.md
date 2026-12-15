# API documentation

Use `Authorization: Bearer <token>` for private endpoints under `/api`. Validation errors use 422, authentication failures 401, missing/private objects 404, conflicts 409 and unavailable upstream services 503.

| Method | Path after /api | Purpose |
| --- | --- | --- |
| GET | /health, /sample | Service status and bundled route |
| POST | /auth/register, /auth/login | Register or issue JWT |
| GET, PATCH | /profile | Read or change display name |
| GET, POST | /contacts | List or add owned contacts |
| PUT, DELETE | /contacts/:id | Update or delete an owned contact |
| POST, GET | /contacts/:id/verify, /verify-contact/:token | Request and accept contact verification |
| GET | /geocode?q=place | Explicit place search |
| POST | /route | OSRM route from coordinate pair fields from and to |
| GET, POST | /journeys | History or create a journey with tracking consent |
| GET | /journeys/active, /journeys/:id | Read an owned journey |
| GET | /journeys/:id/path | Read the latest 2,000 GPS fixes meeting the accuracy threshold |
| POST | /journeys/:id/location | Submit GPS payload |
| POST | /journeys/:id/confirm | Confirm current intentional detour |
| POST | /journeys/:id/finish | Set status to ended or arrived |
| POST, DELETE | /journeys/:id/share | Issue with consent or revoke |
| GET | /shared/:token | Limited active journey view |
| POST | /sos | Create SOS and channel delivery records |
| GET, PATCH | /alerts, /alerts/:id | List alerts or acknowledge one |
| GET | /ml/metrics, /ml/model-info, /predictions | Load evaluation and owned predictions |

Socket.IO authenticates the handshake with the same JWT and accepts `location` with journey ID, point and acknowledgement callback. Valid points include latitude, longitude, accuracy, optional speed and heading, and either a browser timestamp or simulation time. FastAPI serves `/health`, `/predict`, `/metrics` and `/model-info` on a private loopback port.
