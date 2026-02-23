# OrbisCloud Monorepo

OrbisCloud is a multi-service Minecraft network backend that combines:
- **orbis-bot**: Discord + FastAPI control plane and action queue.
- **orbis-velocity-link**: Velocity edge plugin for link/auth/maintenance decisions.
- **orbis-paper-agent**: Paper/Folia-compatible execution agent for in-game actions.
- **orbis-web**: Next.js webstore/admin surface.
- **orbis-host-agent**: host-local signed service control daemon (systemd/panel wrapper bridge).

This documentation set was refreshed to focus on production operations, failure handling, and cross-service cohesion.

## Quick links
- Deployment and setup: `docs/BUILD_AND_SETUP.md`
- Capability and system fit: `docs/SYSTEM_STATUS_AND_GOALS.md`
- Configuration matrix: `docs/CONFIG_KNOBS.md`
- Folia/Paper scheduler discipline: `docs/FOLIA_SUPPORT.md`
- Operational checklist: `ROLL_OUT_CHECKLIST.md`

## Current architecture summary
1. Players authenticate/link via Velocity + Discord (through Orbis Cloud).
2. Purchases and admin events originate from Orbis Web or Discord workflows.
3. Orbis Cloud signs/queues actions per server target.
4. Paper Agent polls, validates, and executes action slices safely in scheduler contexts.

## Known risk themes to watch
- Service boot/runtime drift (e.g., systemd `status=203/EXEC` from invalid `ExecStart` path).
- Secret/config drift between Cloud, Velocity, Paper, Web.
- `.env` loss during deploy or git operations when env files are not isolated from git-controlled files.

## Documentation hygiene
- Legacy storefront notes are retained only as **archived context** under `orbis-tebex-storefront/`.
- Canonical web surface is `orbis-web/`.


## Edge and identity routing note
- Production `orbis-web` auth is expected behind Cloudflare with DNS managed via Spaceship (or an equivalent registrar + authoritative DNS setup).
- Discord OAuth callback hostnames must match the public HTTPS web origin used by `AUTH_URL`; localhost callbacks are dev-only.
