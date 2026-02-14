Orbis Paper Agent (backend executor)

This plugin runs on each Paper backend server.

What it does
- Polls Orbis Cloud for actions destined for this server
- Executes actions safely (console commands on main thread, optional Bukkit API helpers)
- ACKs results back to Cloud
- Idempotency: persists executed action IDs so commands are never double-run across restarts

Compatibility / future-proofing additions (v1.2.0)
- New action types supported without future agent updates:
  - EXEC (single command)
  - EXEC_BATCH (list of commands)
  - MACRO (server-local macro registry via config.yml)
  - WHITELIST_SYNC (Bukkit whitelist API, more stable than commands)
  - BAN / UNBAN (best-effort Bukkit API)
- Unknown action types can still be interpreted if payload includes command/commands.
- Optional POST /agent/heartbeat (if Cloud implements it). If Cloud returns 404, the agent disables heartbeats automatically.
- /maintenance command on the backend server to toggle control-plane maintenance for this server (signed).
- /orbisagent reload|health|ping for ops.

Build
  gradle clean jar

Install
1) Copy build/libs/orbis-paper-agent-1.2.0.jar to each Paper backend's plugins/
2) Edit plugins/OrbisPaperAgent/config.yml:
   - serverName (must match Cloud targeting)
   - botBaseUrl
   - sharedSecret (must match Cloud API_SHARED_SECRET)

Security notes
- Uses X-Orbis-Ts / X-Orbis-Nonce / X-Orbis-Sig (v2 signing)
- stop/reload variants are hard-denied, regardless of break-glass
- Denylist/allowlist are prefix-based and case-insensitive
