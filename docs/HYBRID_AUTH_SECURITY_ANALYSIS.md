# Hybrid Auth Security Analysis

Post-completion security analysis for the OrbisCloud hybrid authentication system (all 7 phases of `docs/HYBRID_AUTH_ROADMAP.md`).

## Executive summary

Supporting three player categories (Java Premium, Bedrock/Geyser, Cracked/Offline) significantly expands the attack surface compared to the prior premium-only model. This document enumerates the new threat vectors, their mitigation status, and the recommended security SLOs for ongoing operations.

## Attack surface changes

### Before hybrid auth (premium-only)
- Single auth path: Mojang online-mode verification at proxy.
- Single identity model: Mojang UUID.
- No challenge/response flow in the connection pipeline.

### After hybrid auth (three-category)
- Three distinct auth paths with different trust levels.
- Identity forking at `PreLoginEvent` based on username resolution.
- External API dependencies (Mojang API + Discord API) in the connection critical path.
- In-memory auth cache (`authTypeCache`) as a new state surface.
- Discord DM delivery as a required component of cracked player login.
- Limbo server as a new restricted game-state with command gating.

## Threat vectors

### 1. Username squatting race

**Description**: A cracked player registers a username identical to a premium player before the premium player connects, potentially intercepting their identity slot.

**Risk level**: High

**Mitigation status**:
- ✅ `authTypeCache` resolves username → auth type at `PreLoginEvent`, before game connection.
- ✅ Mojang API check (`auth_resolve_path`) determines whether the name belongs to a premium account.
- ⚠️ **Gap**: If the Mojang API returns an error (429, timeout), the fail-closed policy prevents connection but does not distinguish squatting from legitimate failure. Monitor `auth_service_unavailable` log events.

### 2. Identity key collision

**Description**: Two accounts (e.g., a cracked player and a Bedrock player) generate the same `identity_key` due to canonicalization collision.

**Risk level**: Medium

**Mitigation status**:
- ✅ `offline_identity_strategy = "name_lower"` produces deterministic keys.
- ✅ `identity_key` dual-write on the `access` table enables collision detection via DB inspection.
- ⚠️ **Gap**: No automated alerting on collision events. Add Prometheus counter and alerting rule (see `docs/PREDICTIVE_REMEDIATION.md`, rule 3).

### 3. Challenge token flooding

**Description**: A bot connects repeatedly as cracked players, generating large numbers of Discord 2FA challenges (DMs) to the same Discord account or exhausting the challenge API.

**Risk level**: High

**Mitigation status**:
- ✅ `challengeTimeoutSeconds` (default 300) limits challenge lifetime.
- ✅ `pendingChallenges` map tracks active challenges per player UUID.
- ⚠️ **Gap**: No rate limit on challenge creation per IP or per Discord account. Recommend adding a per-IP challenge rate limit in orbis-bot's `/api/auth/challenge` endpoint.
- ⚠️ **Gap**: `authTypeCache` has no size cap pre-eviction fix — addressed by `authCacheMaxSize` + `pruneAuthTypeCache()` in this PR.

### 4. Mojang API cache poisoning

**Description**: An attacker manipulates a cached auth type entry (e.g., by connecting as a username that is currently cached as "cracked" but is actually premium) to bypass Mojang verification.

**Risk level**: Medium

**Mitigation status**:
- ✅ Cache entries carry `expiresAtMs` — default TTL 600 seconds limits exposure window.
- ✅ Cached entries are keyed by lowercase username, not by connection IP.
- ✅ `pruneAuthTypeCache()` evicts expired entries every 60 seconds (added in this PR).
- ⚠️ **Gap**: If the Mojang API changes the auth type for a username (e.g., a cracked player purchases premium), the old cache entry will persist until TTL expiry. This is acceptable given the 600s TTL.

### 5. Bedrock prefix spoofing

**Description**: A Java player uses a username beginning with the configured `bedrock_prefix` (`.`) to attempt to masquerade as a Bedrock player.

**Risk level**: Medium

**Mitigation status**:
- ✅ Floodgate API check (`floodgateApiAvailable`) is performed at connection time.
- ✅ `bedrock_spoof_kick` message is sent to players with a Bedrock prefix who are not authenticated via Floodgate.
- ✅ Phase 2 spoof detection is active when `floodgate_enabled = true`.

### 6. Limbo escape via allowed command abuse

**Description**: An unlinked cracked player in limbo abuses allowed commands (`/link`, `/discord`, `/survival`) to reach gated servers or perform unintended actions.

**Risk level**: Low

**Mitigation status**:
- ✅ `allowedLimboCommands` set enforces strict command allowlist for limbo players.
- ✅ `limbo_chat_blocked` prevents chat in limbo for unverified players.
- ✅ Server-level gating (`gatedServersLower`) prevents limbo players from connecting to gated backends.

### 7. Chat signature replay (1.21.4+)

**Description**: A cracked player or MITM attacker sends chat packets with forged/replayed Mojang signatures.

**Risk level**: Low (mitigated by proxy-level stripping)

**Mitigation status**:
- ✅ `strip_chat_signatures = true` strips all signatures from cracked player chat before forwarding.
- ✅ `enforce-secure-profile=false` is required on backend Paper servers to accept unsigned chat.
- ℹ️ Premium players are unaffected — their signatures are preserved.

## Performance implications

### Auth-resolve hotpath latency

The `PreLoginEvent` handler calls the auth-resolve endpoint synchronously (relative to the player connection pipeline). Latency in this path directly affects connection time for all players.

- **Target SLO**: auth-resolve P99 < 2 seconds (see alerting rule 6 in `docs/PREDICTIVE_REMEDIATION.md`).
- **Risk**: Mojang API 429 or timeout causes fail-closed rejection — players cannot connect during Mojang API degradation.
- **Mitigation**: `authTypeCache` with 600s TTL dramatically reduces Mojang API calls for returning players.

### SQLite contention under hybrid auth

The addition of `auth_sessions`, `auth_challenges`, and `nonces` table churn under three-category auth load increases SQLite WAL contention.

- **Signal**: `orbis_db_write_duration_seconds` P95 > 100ms.
- **Mitigation plan**: SQLite → PostgreSQL migration (`docs/POSTGRESQL_MIGRATION.md`).

### Auth cache memory (authTypeCache)

Without a size cap, bot/scanner connection floods can fill `authTypeCache` with tens of thousands of entries.

- **Fix**: `authCacheMaxSize` (default 10,000) + `pruneAuthTypeCache()` scheduled every 60 seconds (implemented in this PR).
- **Monitor**: Track `authTypeCache.size()` via Prometheus gauge if metrics are added to velocity-link.

### Challenge polling loops

Each pending cracked player challenge spawns a scheduled poll task. Under high cracked player load, many concurrent poll tasks can accumulate.

- **Bounded by**: `challengeTimeoutSeconds` (default 300s) — tasks self-cancel on timeout.
- **Monitor**: `orbis_active_challenges` gauge.

## Cross-service security contract verification checklist

- [ ] `shared_secret` / `key_id` match between orbis-bot keyring and velocity-link config.
- [ ] `auth_resolve_path` returns deterministic auth type for all three player categories.
- [ ] `auth_challenge_path` rate-limited in orbis-bot per IP and per Discord account.
- [ ] `enforce-secure-profile=false` confirmed on ALL backend Paper servers.
- [ ] `floodgate_enabled = true` only if Floodgate/Geyser is actually installed on the proxy.
- [ ] `identity_key` dual-write verified via DB inspection on the `access` table.
- [ ] `authCacheMaxSize` set appropriately for expected player count (default 10,000 is suitable for most networks).
- [ ] Mojang API fallback behavior verified: connect a premium player while Mojang API is unreachable (should fail-closed).
- [ ] Discord DM delivery verified: DMs must be open on the test Discord account for cracked auth to succeed.

## Recommended security SLOs

| Metric | Target | Alert threshold |
|---|---|---|
| Auth-resolve latency P99 | < 2 seconds | > 2s for 3+ minutes |
| Cracked challenge delivery rate | > 95% | < 80% for 5+ minutes |
| Auth cache hit rate | > 70% (returning players) | < 70% for 3+ minutes |
| Identity collision rate | 0 per hour | Any collision event |
| Challenge timeout rate (cracked) | < 5% | > 20% for 2+ minutes |
| Nonce cache size | < 10,000 | > 15,000 for 2+ minutes |
| Auth cache size | < 8,000 (below 10,000 cap) | Approaching cap — eviction active |
