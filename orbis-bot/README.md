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

## Operator security notes (scoped keys)
Use `ORBIS_KEYRING_JSON` with one key per client and least privilege scopes.

Minimum OrbisPaperAgent scope contract:
- `agent:*` for agent control-plane actions.
- `player:*` for player state operations.
- `actions:*` for action queue polling/acknowledgement.

Example keyring entries:
```env
ORBIS_KEYRING_JSON={"OrbisPaperAgent":{"secret":"REPLACE_WITH_RANDOM_64CHARS","scopes":["agent:*","player:*","actions:*"],"servers":["survival"]},"storefront":{"secret":"REPLACE_WITH_RANDOM_64CHARS","scopes":["storefront:*","status:read"],"servers":[]}}
```

See `CONFIG.md` for key rotation and least-privilege guidance.

## Cross-service docs
- Root docs index: `docs/DOCUMENTATION_INDEX.md`
- Hybrid auth implementation (all 7 phases): `docs/HYBRID_AUTH_ROADMAP.md`
- Offline/cracked migration reference (completed): `docs/OFFLINE_MODE_MIGRATION.md`
