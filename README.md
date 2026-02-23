# OrbisCloud Monorepo

OrbisCloud is a multi-service Minecraft network backend + storefront platform:
- **orbis-bot**: Discord + FastAPI control plane and action queue.
- **orbis-velocity-link**: Velocity edge plugin for link/auth/maintenance decisions.
- **orbis-paper-agent**: Paper/Folia-compatible execution agent for in-game actions.
- **orbis-web**: Next.js storefront/admin surface.

## Single source of documentation
Use **`docs/USER_GUIDE.md`** as the canonical operator guide for:
- installation and bootstrap order,
- production setup (Hetzner + game hosts),
- secret/key management,
- troubleshooting (`203/EXEC`, `.env` safety),
- rollout and verification.

## Quick links
- Canonical guide: `docs/USER_GUIDE.md`
- Deployment details: `docs/BUILD_AND_SETUP.md`
- Configuration matrix: `docs/CONFIG_KNOBS.md`
- Cohesion/risk/roadmap: `docs/SYSTEM_STATUS_AND_GOALS.md`
- Folia scheduler discipline: `docs/FOLIA_SUPPORT.md`
- Rollout checklist: `ROLL_OUT_CHECKLIST.md`

## Current architecture summary
1. Players authenticate/link via Velocity + Discord (through Orbis Cloud).
2. Purchases/admin events originate from Orbis Web or Discord workflows.
3. Orbis Cloud signs + queues actions per server target.
4. Paper Agent polls, validates, executes, and ACKs action slices.

## Non-negotiable production rules
- Keep runtime secrets **outside git-tracked files**.
- Use key-id scoped ORBIS signature auth across all service-to-service traffic.
- Enforce strict scheduler discipline for Paper/Folia workloads.
- Treat `systemd status=203/EXEC` as a service-unit execution/path issue first.
