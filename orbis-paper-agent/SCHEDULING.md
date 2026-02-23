# orbis-paper-agent Scheduler Context Map

## Contexts
- **Async**: poll Cloud, HTTP signing/requests, heartbeat operations.
- **Global**: command dispatch queues and safe server-wide interactions.
- **Region**: location-bound world edits (`runAtLocation`).
- **Entity**: player/entity operations (`runOnEntityNextTick`).

## Hop-back rule
Use UUIDs across async boundaries; reacquire player/entity context when hopping back before mutations.


## Config Distribution Scheduling
- Async: fetch `/config/bundle/paper/{server}` and verify signature/keyId.
- Async -> Global hop: runtime applies only safe fields (`pollSeconds`, report endpoint metadata).
- Async: report `/config/report-applied` with active hash/version.
