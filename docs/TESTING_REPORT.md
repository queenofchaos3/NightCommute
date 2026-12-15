# Testing report

See the project root BUILD_STATUS.md for observed results. Unit tests verify segment projection, GPS accuracy handling, normal/noisy travel, warning and escalation deduplication, safe-detour confirmation and discontinuous GPS evidence. The integration test creates a randomly named MongoDB database and starts dedicated services on port 3011 and 8011. It uses fictional contacts and checks authentication, ownership, contact CRUD, journey, Socket.IO, sharing lifecycle, notifications and ML failure. No SMTP credentials are needed.
