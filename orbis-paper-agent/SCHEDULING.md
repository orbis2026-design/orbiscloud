# SCHEDULING

## Context map
- **Async**: Polling, heartbeat, HTTP and signing work (`runAsyncNow`, `runAsyncFixedRateSeconds`).
- **Global**: Console command dispatch queue and command reply hop-back (`runGlobalNow`, `runGlobalFixedRateTicks`).
- **Region**: Available via `runAtLocation` helper.
- **Entity**: Available via `runOnEntityNextTick` helper.

## Hop points
- Maintenance command: async HTTP request, then hop back to global context before `sender.sendMessage`.
