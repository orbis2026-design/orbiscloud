# orbis-bot (Orbis Cloud)

Python service combining:
- Discord bot commands/workflows.
- FastAPI endpoints for signed integration traffic.
- Central action queue and maintenance/access control state.

## Why it matters
This is the control-plane glue between Velocity, Paper Agent, and Web.

## Known production pitfalls
- systemd `status=203/EXEC`: executable path/permission/service unit mismatch.
- Missing/drifted env values cause startup/auth failures by design.
- SQLite file location/permissions can degrade reliability.

## Primary docs
- Canonical guide: `../docs/USER_GUIDE.md`
- Build/setup: `../docs/BUILD_AND_SETUP.md`
- Config matrix: `../docs/CONFIG_KNOBS.md`
- Local references: `CONFIG.md`, `COMMANDS.md`, `SCHEDULING.md`
