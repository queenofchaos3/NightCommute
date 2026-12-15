# Project overview

NightCommute monitors foreground traveller movement against a planned route. Users can plan and start trips, give tracking and sharing consent, confirm safe detours, invoke SOS, and review outcomes. Trusted contacts can use an expiring link during the active trip. The simulator exercises the same API, state machine and ML models with a local Bengaluru sample.

The final implementation substitutes OpenStreetMap, Leaflet, Nominatim and OSRM for the synopsis's Google Maps services to avoid a billing dependency. It extends the original safety workflow with Random Forest classification, Isolation Forest anomaly scoring, a reproducible synthetic-data evaluation, and an auditable notification preview. SDG 11 includes safe, accessible and sustainable urban transport. This project explores how route visibility and trusted-contact communication can support that objective.
