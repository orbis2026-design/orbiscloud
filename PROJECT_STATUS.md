# Project Status Snapshot

## Network fit assessment
Current components can provide a full Minecraft backend/webstore pipeline:
- Identity/linking + moderation in Discord + Cloud.
- Proxy-gate enforcement in Velocity.
- In-server execution in Paper/Folia.
- Purchase/admin UX in Orbis Web.

## Health summary
- **Architecture cohesion**: good with strict config discipline.
- **Operational risk**: medium (multi-service secret/config coupling).
- **Scalability headroom**: moderate while Cloud remains SQLite-backed.

## Immediate actions
1. Use `docs/USER_GUIDE.md` as single operational source of truth.
2. Keep runtime secrets out of repo and injected at runtime.
3. Implement OWNER step-up control patterns in `orbis-web` for privileged operations.
