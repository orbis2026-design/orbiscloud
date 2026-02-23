# orbis-paper-agent Scheduler Context Map

## Step 1 — Intake & Audit
- Current code already uses `OrbisSchedulers` for async/global work and avoids direct `Bukkit.getScheduler()` in Java sources.
- Highest Folia risk areas are async callback hop points where entity/player access could leak across context boundaries.
- Feasibility: **High**.
- Estimated completion for this hardening slice: **~30 minutes**.

## Step 2 — Design Spec

### Architecture plan (current slice)
- Keep runtime logic in existing plugin class.
- Strengthen build-time protection to prevent regressions into legacy scheduler APIs.
- Keep scheduler map explicit and verify hop rules in docs.

### Scheduler context map
- **Async (`runAsyncNow`)**: Cloud polling, signature verification, HTTP and JSON processing.
- **Global (`runGlobalNow`)**: command dispatch and other server-global interactions.
- **Region (`runAtLocation`)**: world/block mutations only.
- **Entity (`runOnEntityNextTick`)**: player/entity mutations and post-async hop-back actions.

### Hop points
- Persist identifiers (UUID/string IDs) across async boundaries.
- Re-acquire player/entity handles only inside Entity context.

### Slice plan
1. Migrate build script to Kotlin DSL for Java 21 + Paper API declaration.
2. Add a strict `forbidLegacySchedulers` verifier that reports file/line offenders.
3. Wire verifier into `check` to fail CI/build immediately on forbidden scheduler usage.

## Config Distribution Scheduling
- Async: fetch `/config/bundle/paper/{server}` and verify signature/keyId.
- Async -> Global hop: runtime applies only safe fields (`pollSeconds`, report endpoint metadata).
- Async: report `/config/report-applied` with active hash/version.
