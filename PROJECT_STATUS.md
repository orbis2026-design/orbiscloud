# Project Status Snapshot

## Network fit assessment
The current components can provide a full Minecraft network backend/webstore pipeline:
- Identity/linking and moderation in Discord + Cloud.
- Proxy-gate enforcement in Velocity.
- In-server command/action execution in Paper/Folia.
- Purchase/admin UX in Orbis Web.

## Health summary
- **Architecture cohesion**: good, if config discipline is maintained.
- **Operational risk**: medium, due to multi-service secret/config coupling.
- **Hybrid auth**: live — three player categories (Java Premium, Bedrock/Geyser, Cracked/Offline) supported; 3× identity write load on SQLite under concurrent webhook + auth-resolve + action-poll + link-status traffic.
- **Scalability headroom**: moderate with SQLite; PostgreSQL migration planned to address write contention under hybrid auth load.

## Immediate action items
1. Stabilize production process manager configs.
2. Externalize env files and secrets.
3. Keep docs synchronized per release to avoid stale rollout instructions.
4. Monitor hybrid auth cache hit rate and auth-resolve latency (predictive remediation infrastructure).
5. Plan SQLite → PostgreSQL migration for orbis-bot under hybrid auth identity load.

## Completed milestones
- **HYBRID_AUTH_ROADMAP**: All 7 phases complete. Java Premium, Bedrock/Geyser, and Cracked/Offline player categories are fully supported with cryptographic auth forking, Discord 2FA challenges, limbo command restrictions, and chat signature stripping. See `docs/HYBRID_AUTH_ROADMAP.md`.
