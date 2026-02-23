# Paper/Folia Scheduler Discipline

This repository uses context-based scheduling rules to remain compatible across Paper and Folia runtimes.

## Required execution contexts
- **Async**: HTTP, DB, JSON, compute.
- **Global**: console/rules/server-wide state.
- **Region**: location/chunk/block mutations.
- **Entity**: player/entity actions (teleport, inventory, UI/effects).

## Guardrails
- No `Bukkit.getScheduler()` or legacy `runTask*` APIs in Paper plugins.
- Store UUIDs across async boundaries, not live Player/Entity references.
- Hop back from async to entity/region/global context before game-state mutation.

## Existing implementation status
- `orbis-paper-agent` contains `OrbisSchedulers` helper and context usage in polling, heartbeat, and command queue handling.
- `orbis-velocity-link` uses Velocity scheduler/futures (not Bukkit APIs).

## Review checklist
- I/O isolated to async context.
- Game-world operations isolated to region/entity context.
- Scheduled loops are bounded and cancellable on plugin disable.
