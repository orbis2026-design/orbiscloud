# Scheduling Context Map

This Velocity plugin uses Velocity scheduler contexts:

- **Proxy scheduler task context**
  - Command response messages.
  - Poll timer ticks (`startPollingForAccess`, action polling).
  - Connection requests (`createConnectionRequest(...).fireAndForget()`).

- **Async (`CompletableFuture`) context**
  - HTTP calls to OrbisBot (`checkLinkStatusAsync`, `createLinkCodeAsync`, access checks).
  - LuckPerms load/save calls in `maybeGrantLinkGroup`.

## Hop Points

- `/link`:
  1. Proxy thread receives command.
  2. Async link status check.
  3. Hops back to proxy scheduler for player messaging and routing actions.

- Link completion polling:
  1. Proxy timer tick invokes async link status check.
  2. Hops back to proxy scheduler to notify player, grant/fallback flow, and optional auto-send.

No legacy Bukkit scheduler API calls are allowed; Gradle verification enforces this.
