# orbis-bot (Orbis Cloud)

Python service combining:
- Discord bot commands/workflows.
- FastAPI endpoints for signed integration traffic.
- Central action queue and maintenance/access control state.

## Why it matters
This is the control plane glue between Velocity, Paper Agent, and Web.

## Current known production pitfalls
- systemd `status=203/EXEC`: bad executable path/permissions in service unit.
- Missing or drifted `.env` values causes startup hard-fail by design.
- SQLite file placement/permissions can silently degrade reliability.

## See also
- `CONFIG.md`
- `COMMANDS.md`
- `SCHEDULING.md`
- root `docs/BUILD_AND_SETUP.md`
