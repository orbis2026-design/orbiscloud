# OrbisCloud Documentation Index and Coverage Scan

This document is the central navigation page for systems, modules, capabilities, setup, usage, development workflow, troubleshooting, and cross-service synergies.

> Status: development phase (not production).

## 1) System modules (monorepo)

- `orbis-bot/` — Orbis Cloud control-plane service (Discord + FastAPI + action queue)
- `orbis-velocity-link/` — Velocity edge plugin for player gating/linking/social commands
- `orbis-web/` — Next.js storefront/admin/control surfaces
- `orbis-paper-agent/` — backend Paper/Folia execution agent (referenced by root architecture docs)
- `orbis-host-agent/` — host-local signed service control daemon (referenced by root architecture docs)

## 2) Core docs by purpose

### Architecture and status
- `README.md` (root overview)
- `docs/SYSTEM_STATUS_AND_GOALS.md`
- `docs/ROADMAP_50.md`
- `docs/HYBRID_AUTH_ROADMAP.md`

### Setup and deployment
- `docs/BUILD_AND_SETUP.md`
- `docs/CONFIG_KNOBS.md`
- `orbis-bot/CONFIG.md`
- `orbis-velocity-link/CONFIG.md`
- `orbis-web/CONFIG.md`

### Usage and operations
- `orbis-bot/COMMANDS.md`
- `orbis-velocity-link/COMMANDS.md`
- `orbis-web/README.md` (admin/store usage + setup)

### Scheduling/threading discipline
- `docs/FOLIA_SUPPORT.md`
- `orbis-bot/SCHEDULING.md`
- `orbis-velocity-link/SCHEDULING.md`
- `orbis-web/SCHEDULING.md`

### Release history
- `orbis-bot/CHANGELOG.md`
- `orbis-velocity-link/CHANGELOG.md`
- `orbis-web/CHANGELOG.md`

## 3) Capability map and synergies

### orbis-bot capabilities
- Signed v2 API endpoints for proxy/agents/web
- Discord workflow integration
- Action queue and ack model
- Central maintenance/access state

### orbis-velocity-link capabilities
- Proxy-edge access checks
- Discord link-code flow
- Maintenance gate with bypass permissions
- Social/friends/party command bridge
- Hybrid auth: cryptographic forking for Java Premium, Bedrock/Geyser, and Cracked/Offline players

### orbis-web capabilities
- Storefront and policy pages
- Admin control/diagnostics
- Owner security workflows (MFA/step-up)
- Signed service integration into cloud/control

### Synergies across modules
- **Identity + access**: velocity-link defers authorization to cloud; web/admin can alter states consumed by velocity-link.
- **Action execution chain**: web/admin/discord trigger cloud actions; paper-agent consumes queue; proxy reflects player-side impact.
- **Maintenance operations**: cloud and proxy maintain a shared maintenance truth, with role-gated bypass behavior.

## 4) Troubleshooting quick map

- Boot/runtime service failures: see `docs/BUILD_AND_SETUP.md`
- Config/secret drift: see `docs/CONFIG_KNOBS.md`
- Scheduler/threading safety: see `docs/FOLIA_SUPPORT.md`
- Proxy linking/gating issues: see `orbis-velocity-link/CONFIG.md` + `COMMANDS.md`
- Web auth/control issues: see `orbis-web/CONFIG.md`

## 5) Identity and authentication

- `docs/HYBRID_AUTH_ROADMAP.md` — completed hybrid auth implementation (all 7 phases)
- `docs/OFFLINE_MODE_MIGRATION.md` — completed migration reference (offline/cracked identity)

## 6) Completed migration reference

The offline/cracked identity migration is complete. For historical context and post-migration audit:

- `docs/OFFLINE_MODE_MIGRATION.md`

This guide covers the pre-production rollout sequencing and compatibility hardening that was completed as part of the HYBRID_AUTH_ROADMAP.
