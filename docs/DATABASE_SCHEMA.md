# Database schema

```mermaid
erDiagram
 USER ||--o{ CONTACT : owns
 USER ||--o{ JOURNEY : takes
 JOURNEY ||--o{ LOCATION : records
 JOURNEY ||--o{ PREDICTION : scores
 JOURNEY o|--o{ ALERT : produces
 JOURNEY ||--o{ SHARE : authorises
 ALERT ||--o{ DELIVERY : records
 CONTACT ||--o{ DELIVERY : receives
```

Users have a unique email and bcrypt hash. Contacts hold notification channels, ownership, consent, and verification status. Journeys store the plan and active monitoring snapshot. A partial unique index allows one active journey per user. Location logs, alert payloads, delivery previews and prediction records use configurable TTL indexes. Latest fix and trusted fix are cleared at journey completion. Planned routes remain in private journey history. Share tokens are hashed and checked against expiry and active journey status on every request. Changes to configured retention should be migrated to MongoDB indexes for existing installations.
