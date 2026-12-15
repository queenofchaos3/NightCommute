# System architecture

```mermaid
flowchart LR
  Browser[React and Leaflet PWA] <-->|REST and Socket.IO| API[Express safety API]
  API <--> DB[(MongoDB)]
  API <-->|Movement features| ML[FastAPI models]
  API --> Map[OSRM and Nominatim]
  Browser --> Tiles[OpenStreetMap tiles]
  API --> Mail[Optional SMTP]
  Contact[Trusted contact] -->|Expiring link| API
```

```mermaid
flowchart TB
  GPS[Browser GPS] --> Input[Validate and check freshness]
  Sim[Simulation clock and route] --> Input
  Input --> Rule[Evaluate route distance and persistence]
  Rule --> Models[Request optional model scores]
  Rule --> Alert[Mandatory rule event]
  Models --> Advisory[Movement advisory]
  SOS[Manual SOS] --> Alert
  Alert --> Delivery[Insert alert and channel delivery records]
  Advisory --> Delivery
  Delivery --> UI[Traveller alert history]
```

The backend models a journey as a route polyline and an ordered stream of fixes. Express authenticates private requests, and Socket.IO rooms isolate user events. A bounded process cache backs provider lookups. Nominatim and FOSSGIS OSRM each have a queue with at least 1.1 seconds between requests. They receive explicit place searches and route requests. The local demonstration sample bypasses both providers. See the [Nominatim policy](https://operations.osmfoundation.org/policies/nominatim/) and [FOSSGIS routing policy](https://routing.openstreetmap.de/about.html).
