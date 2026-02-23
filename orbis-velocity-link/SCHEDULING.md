# orbis-velocity-link Scheduling

## Context map
- **Async/Futures (Velocity)**: HTTP calls, JSON parsing, signature/canonical payload generation.
- **Proxy scheduler loop (Velocity)**: periodic poll ticks and maintenance/link refresh intervals.
- **Player interaction hop-back**: connection requests and player-facing messaging executed in Velocity-safe callback context.

## Guardrails
- This plugin is Velocity-only and does not use Bukkit APIs at runtime.
- Build includes `forbidLegacySchedulers` to fail fast if forbidden Bukkit legacy scheduler tokens are introduced in source.
