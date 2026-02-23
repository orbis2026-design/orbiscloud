# orbis-velocity-link

Velocity edge plugin for Orbis Cloud integration.

## Role in the stack
- Enforces player access/link state at proxy edge.
- Provides player commands (`/link`, `/maintenance`, `/survival`).
- Bridges maintenance/social state from Cloud to network edge.

## Build hardening
- Canonical source is `orbis-velocity-link/src/*`; duplicated nested tree is intentionally kept synchronized to avoid merge conflicts.
- Build enforces a legacy scheduler guardrail task (`forbidLegacySchedulers`) during `compileJava` and `check`.
- Signature helper methods are hardened to avoid method-signature drift during signed-request/config-signing changes.

## Primary docs
- Canonical guide: `../docs/USER_GUIDE.md`
- Build/setup: `../docs/BUILD_AND_SETUP.md`
- Config matrix: `../docs/CONFIG_KNOBS.md`
