# orbis-velocity-link

Velocity edge plugin for Orbis Cloud integration.

## Canonical module location
- **Canonical module:** `orbis-velocity-link/` (this directory).
- **Java target:** Java 21 toolchain.
- Build and release tasks must be run from this canonical module root (for example: `./gradlew clean build`).
- Any historical nested copies are archived under `orbis-velocity-link/archive/` and are not part of CI or release workflows.

## Role in the stack
- Evaluates player access/link status at proxy edge.
- Exposes player-facing commands (`/link`, `/maintenance`, `/survival`).
- Bridges maintenance and social state from Cloud to network edge behavior.

## Migration documentation
- Root docs index: `docs/DOCUMENTATION_INDEX.md`
- Offline/cracked migration runbook: `docs/OFFLINE_MODE_MIGRATION.md`
