# Hybrid Auth Roadmap

Full Java Premium / Bedrock (Floodgate/Geyser) / Cracked (Offline) network support.

---

## Phase 1: PreLoginEvent Cryptographic Forking (Critical Path)

Subscribe to Velocity's `PreLoginEvent` in `OrbisProxyLink` and decide `forceOnlineMode()` vs `forceOfflineMode()` for each incoming connection based on:

- **Bedrock prefix check** — username starts with `.` → `forceOfflineMode()` (Floodgate handles its own auth).
- **DB/Cache lookup** via orbis-bot FastAPI — known premium → `forceOnlineMode()`, known cracked → `forceOfflineMode()`.
- **Mojang API fallback** for unknown players (`api.mojang.com/users/profiles/minecraft/<name>`):
  - 200 response with UUID → premium → `forceOnlineMode()` and cache result.
  - 404 response → cracked → `forceOfflineMode()` and cache result.
  - 429 / network error + player not in DB → **reject connection** (fail-closed; never default to offline for unknown names).
- Add an in-memory TTL cache (Caffeine or `ConcurrentHashMap` with timestamps) on the proxy for `username → auth_type` to avoid round-trips on returning players.

This is the **single critical-path blocker** — without it, the network cannot distinguish Premium from Cracked at the protocol level. All other phases depend on it.

---

## Phase 2: Floodgate/Bedrock Spoof Detection

In `LoginEvent` (fires after the handshake completes):

- Query `FloodgateApi.getInstance().isFloodgatePlayer(uuid)`.
- If the connecting player's username has the Bedrock prefix (`.`) but Floodgate reports `false`, **kick immediately**.

This prevents Java cracked players from spoofing Bedrock admin names such as `.Admin`.

**Dependency:** Phase 1.

---

## Phase 3: Discord 2FA Challenge for Cracked Players

Adds a Discord-backed login approval flow for cracked (offline-mode) players who are already linked.

### New endpoints

| Direction | Endpoint | Description |
|-----------|----------|-------------|
| Velocity → orbis-bot | `POST /api/auth/challenge` | Initiate a 2FA challenge for a cracked player |
| orbis-bot → Velocity | `POST /proxy/release` | Webhook to release a player from PicoLimbo to survival |

### Flow

1. Cracked player connects and is confirmed linked (Phase 1 + existing link check).
2. Velocity calls `POST /api/auth/challenge` with `{username, ip_address, challenge_id}`.
3. **IP-session cache check** (12 h TTL): if `ip_address` matches the last approved session, auto-approve and skip Discord DM.
4. If new IP: orbis-bot sends a Discord DM to the linked account with Interactive Buttons **[Approve Login]** / **[Deny & Kick]**.
5. On approval: orbis-bot fires `POST /proxy/release` → Velocity releases the player from PicoLimbo to survival.
6. On denial or timeout: Velocity kicks the player with an explanatory message.
7. **Orphan mitigation**: a new connection by the same username overwrites the active `challenge_id`, rendering stale Discord buttons inert.

**Dependencies:** Phase 1, orbis-bot API additions.

---

## Phase 4: Limbo Command Restriction

Subscribe to `CommandExecuteEvent` and `PlayerChatEvent` on Velocity.

- If the player's current server is PicoLimbo **and** they are not yet linked/verified, **cancel** all commands and chat except:
  - `/link`
  - `/discord`
  - `/survival`
- Return a "You must link your account first" message for blocked attempts.

This prevents unverified players from executing proxy-level commands such as `/party`, `/friend`.

**Dependency:** Phase 1.

---

## Phase 5: Premium Name Takeover Pipeline

Handles the case where a real Mojang account owner connects after a cracked player has been using the same name.

### Steps

1. Add a `/premium claim` Discord slash command to orbis-bot.
2. When the real Mojang account owner proves ownership (via Mojang auth token or session server challenge), unlink the cracked player's Discord anchor from that username.
3. The cracked player is required to `/rename <NewName>` via Discord before they can reconnect.
4. orbis-paper-agent performs a surgical `.dat` file migration and LuckPerms UUID remapping on Paper.
5. Claim plugin data (GriefDefender / GriefPrevention) is migrated via their respective API hooks.

**Dependencies:** Phase 1, orbis-bot Discord bot additions, orbis-paper-agent rename pipeline.

---

## Phase 6: DB Schema Evolution

### Problem

The current `access` table uses `uuid TEXT PRIMARY KEY`. A cracked player's offline UUID is derived from their username, so a name change produces a new UUID and orphans the existing `access` row.

### Solution

Migrate to use `discord_id` (or the existing `identity_key` field from `IdentityEnvelope`) as the primary anchor instead of UUID.

### Migration plan

1. Add `identity_key` column to `access` table and dual-write on all inserts/updates (Phase A, per `docs/OFFLINE_MODE_MIGRATION.md`).
2. Back-fill existing rows using the orbis-bot `mc_lookup_name` cache.
3. Switch reads to prefer `identity_key`; keep UUID as a secondary index for legacy lookups (Phase B).
4. Drop UUID as primary key once all clients are updated (Phase C).

**Dependencies:** Phase 1 (to reliably populate `identity_key` at connect time).

---

## Phase 7: Chat Signature Handling (1.21.4+)

Cracked players do not have Mojang-signed chat profiles, which causes kicks on Paper servers with `enforce-secure-profile=true`.

### Changes

- Set `enforce-secure-profile=false` in `paper-global.yml` (required for cracked players).
- Add a proxy-level chat event handler to **strip or normalize** Mojang chat signatures uniformly before forwarding to backends.
- Ensures cracked players are not kicked for unsigned packets while preserving the chat-reporting pipeline for premium users on supported clients.

**Dependencies:** Phase 1.

---

## Dependency Graph

```
Phase 1 (PreLoginEvent forking)
├── Phase 2 (Floodgate spoof detection)
├── Phase 3 (Discord 2FA challenge)   ← also needs orbis-bot API additions
├── Phase 4 (Limbo command restriction)
├── Phase 5 (Premium name takeover)   ← also needs orbis-paper-agent work
├── Phase 6 (DB schema evolution)
└── Phase 7 (Chat signature handling)
```

Phase 1 is the absolute prerequisite. Phases 2, 4, and 7 can be implemented immediately after Phase 1. Phase 3 additionally requires orbis-bot API work. Phase 5 is the most invasive and requires coordination across orbis-bot, orbis-paper-agent, and orbis-velocity-link.

---

## Existing Infrastructure Already in Place

| Component | Status |
|-----------|--------|
| `IdentityEnvelope` record with `networkMode`, `platform`, `identityKey` | ✅ |
| `identity_mode = "canonical"` and `offline_identity_strategy` config | ✅ |
| Mojang API lookup with DB caching in orbis-bot (`mc_lookup_name`) | ✅ |
| Signature v2 (HMAC-SHA256) for all inter-service communication | ✅ |
| Scoped keyring (`ORBIS_KEYRING_JSON`) with per-client least-privilege scopes | ✅ |
| `docs/OFFLINE_MODE_MIGRATION.md` phased rollout plan | ✅ |
| Phase 1 — `PreLoginEvent` handler with `EventTask.async()` + `/api/auth/resolve` | ✅ |
| Phase 1 — In-memory TTL auth type cache (`username → auth_type`) | ✅ |
| Phase 2 — `LoginEvent` Floodgate spoof detection via reflection | ✅ |
| Phase 3 — `POST /api/auth/challenge` initiation for cracked linked players | ✅ |
| Phase 3 — `GET /api/auth/challenge/status/{challenge_id}` polling endpoint | ✅ |
| Phase 3 — Challenge polling, auto-approve, approve/deny/timeout handling | ✅ |
| Phase 3 — `AuthChallengeView` Discord DM buttons (Approve/Deny) in orbis-bot | ✅ |
| Phase 4 — `CommandExecuteEvent` + `PlayerChatEvent` limbo restriction | ✅ |
| Phase 4 — Configurable `allowed_limbo_commands` + `limbo_server` | ✅ |
| Phase 5 — `premium_claims` table + `/premium claim` Discord slash command | ✅ |
| Phase 5 — `/rename` Discord slash command for displaced cracked players | ✅ |
| Phase 5 — `rename_player` action handler in orbis-paper-agent (`.dat` migration, LuckPerms remap) | ✅ |
| Phase 6A — `identity_key` column on `access` table (ALTER TABLE migration) | ✅ |
| Phase 6A — Dual-write `identity_key` on all `INSERT`/`UPDATE access` statements | ✅ |
| Phase 6B — `migrate_identity_keys()` startup back-fill (name_lower strategy) | ✅ |
| Phase 6B — `GET /access/by-identity/{identity_key}/{server}` endpoint | ✅ |
| Phase 6B — `CREATE INDEX idx_access_identity_key ON access(identity_key)` | ✅ |
| Phase 7 — `strip_chat_signatures` config option in `config.toml` (default true) | ✅ |
| Phase 7 — Chat signature normalization for cracked players in `onPlayerChat` | ✅ |
| Phase 7 — `chat_signature_warning` message + console warning for `enforce-secure-profile` | ✅ |
| Phase 7 — `enforce-secure-profile=false` documentation in `config.toml` | ✅ |
