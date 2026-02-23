# orbis-paper-agent Scheduler Context Map

## Contexts
- **Async**: poll Cloud, HTTP signing/requests, heartbeat operations.
- **Global**: command dispatch queues and safe server-wide interactions.
- **Region**: location-bound world edits (`runAtLocation`).
- **Entity**: player/entity operations (`runOnEntityNextTick`).

## Hop-back rule
Use UUIDs across async boundaries; reacquire player/entity context when hopping back before mutations.
