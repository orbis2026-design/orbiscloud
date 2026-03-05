# HYBRID_AUTH Production Migration Guide

Transitioning from the legacy online-only auth setup to the fully-deployed Hybrid Auth system (all 7 phases complete as of 2026-03-05).

> ⚠️ **Read this guide completely before touching any production service. Partial migrations leave the network in an inconsistent auth state.**

---

## Section 1 — What Changed (HYBRID_AUTH vs. Legacy)

| Area | Legacy | HYBRID_AUTH |
|---|---|---|
| Auth routing | All players forced online-mode | Per-player forking via `PreLoginEvent` |
| Player categories | Java Premium only | Java Premium + Bedrock/Geyser + Cracked/Offline |
| Cracked player auth | Not supported | Discord 2FA challenge via PicoLimbo + IP-session cache |
| DB primary key | `uuid TEXT PRIMARY KEY` | `identity_key` (discord_id anchor) with `identity_key` index |
| Storefront | `orbis-tebex-storefront` | `orbis-web` exclusively |
| Chat signatures | Unmanaged | Proxy-level strip/normalize (`strip_chat_signatures = true`) |
| Spoof detection | None | Phase 2 Floodgate spoof kick |
| Premium name takeover | Manual | `/premium claim` Discord slash command + `.dat` migration |

---

## Section 2 — Pre-Migration Checklist

Verify ALL of the following BEFORE starting the migration:

1. Full database backup (`orbis-bot`'s SQLite file — exact path from `DB_PATH` env).
2. Snapshot/backup of all `.env` files and `config.toml` / `config.yml` files across all services — store them OUTSIDE the repo.
3. Confirm Velocity version compatibility (Java 21 required).
4. Confirm Paper/Folia servers all have `enforce-secure-profile=false` NOT yet set (it will be set as part of migration — pre-verify the current state).
5. Confirm PicoLimbo is running and reachable from Velocity as a backend named `limbo`.
6. Confirm Geyser/Floodgate is installed on Velocity if Bedrock players are expected.
7. Confirm orbis-web is live and healthy (`pnpm start` with `pnpm prisma:deploy` gate passing).
8. Confirm `orbis-tebex-storefront` is no longer running and its DNS/traffic has been pointed to `orbis-web`.

---

## Section 3 — Migration Steps

### Step 1: Backup the database

```bash
# Stop orbis-bot cleanly first
sudo systemctl stop orbis-bot.service

# Copy the SQLite file
cp /path/to/orbis.db /safe/backup/orbis-$(date +%Y%m%d-%H%M%S).db.bak

# Verify the backup is readable
sqlite3 /safe/backup/orbis-*.db.bak ".tables"
```

**Rollback**: restore the `.db.bak` file and restart orbis-bot with the old binary.

---

### Step 2: Update orbis-bot `.env`

Add/verify the new keys required by HYBRID_AUTH:

```dotenv
# Identity and hybrid auth (new in HYBRID_AUTH)
REQUIRE_KEY_ID=true
ALLOW_LEGACY_SIG=false

# These should already exist; verify values are correct:
ORBIS_KEYRING_JSON=...  # must include OrbisPaperAgent, storefront, and web keys with correct scopes
DB_PATH=/path/to/orbis.db

# Tebex controls — if migrating away from tebex, these can be removed or kept as no-ops:
# TEBEX_WEBHOOK_SECRET=...
# TEBEX_REQUIRE_CUSTOM_UUID=...
```

**Rollback**: revert `.env` to the backup copy and restart orbis-bot.

---

### Step 3: Run the DB migration (identity_key back-fill)

The `identity_key` column is added and back-filled automatically at orbis-bot startup via `migrate_identity_keys()`. Verify it completes:

```bash
sudo systemctl start orbis-bot.service
journalctl -u orbis-bot.service -f --no-pager | grep -i "identity_key\|migration\|backfill\|error"
```

Expected: logs show `identity_key` migration complete with 0 errors. If errors appear, stop and investigate before proceeding.

Also manually verify via sqlite3:

```bash
sqlite3 /path/to/orbis.db "SELECT COUNT(*) FROM access WHERE identity_key IS NOT NULL;"
sqlite3 /path/to/orbis.db "SELECT COUNT(*) FROM access WHERE identity_key IS NULL;"
```

The second count should be 0 (or very small for brand-new players with no Discord link yet).

**Rollback**: restore database backup. The `identity_key` column addition is safe to revert by restoring the DB backup.

---

### Step 4: Update orbis-velocity-link `config.toml`

Add all HYBRID_AUTH keys. Do NOT deploy the new plugin jar yet — update config first.

```toml
# --- HYBRID AUTH (new section — add below existing [cloud] config) ---
identity_mode = "canonical"
offline_identity_strategy = "name_lower"
floodgate_enabled = true          # set false if no Geyser/Floodgate
bedrock_prefix = "."
auth_resolve_path = "/api/auth/resolve"
auth_cache_ttl_seconds = 600
auth_cache_max_size = 10000
auth_challenge_path = "/api/auth/challenge"
auth_challenge_status_path_template = "/api/auth/challenge/status/{challenge_id}"
challenge_poll_seconds = 3
challenge_timeout_seconds = 300
limbo_server = "limbo"
allowed_limbo_commands = "link,discord,survival"
strip_chat_signatures = true
```

**Rollback**: revert `config.toml` to the backed-up version.

---

### Step 5: Deploy the new orbis-velocity-link plugin jar

```bash
# Build
cd orbis-velocity-link
./gradlew clean build

# Deploy (stop Velocity cleanly first)
# Replace the existing jar in Velocity plugins/
cp build/libs/orbis-velocity-link-*.jar /path/to/velocity/plugins/

# Restart Velocity
sudo systemctl restart velocity.service
```

Watch logs for:

```
[OrbisProxyLink] Hybrid auth enabled — identity_mode=canonical
[OrbisProxyLink] Auth resolve path: /api/auth/resolve
```

**Rollback**: swap back the old plugin jar and restart Velocity.

---

### Step 6: Set `enforce-secure-profile=false` on all Paper backends

Edit each server's `paper-global.yml`:

```yaml
proxies:
  velocity:
    # ... existing config ...
# Add or update:
unsupported-settings:
  # (location may vary by Paper version — check your paper-global.yml structure)
  enforce-secure-profile: false
```

Then restart each Paper server:

```bash
# Per-server
sudo systemctl restart orbis-survival.service
# or equivalent restart mechanism
```

**Rollback**: set back to `enforce-secure-profile: true` and restart. Note: this will kick cracked players with unsigned chat.

---

### Step 7: Verify the `/api/auth/resolve` endpoint is reachable from Velocity

```bash
# From the Velocity host, test the resolve endpoint (signed request required in production)
curl -i https://cloud.your-domain.net/api/auth/resolve?name=TestPlayer
# Expect: 200 with JSON auth_type field, or 404 for unknown player
```

---

### Step 8: Verify Discord 2FA challenge flow (Phase 3)

- Have a cracked test player connect.
- Confirm they are held in PicoLimbo.
- Confirm the Discord DM is received.
- Approve the login and confirm the player is released to survival.
- Connect again from the same IP — confirm auto-approve (no Discord DM).

---

### Step 9: Verify Floodgate spoof protection (Phase 2)

- Attempt to connect with a Java client using a username starting with `.` (Bedrock prefix).
- Confirm the player is kicked immediately.

---

### Step 10: Remove/shut down `orbis-tebex-storefront`

- Stop the tebex storefront process/container if still running.
- Remove or archive its deployment directory on the host.
- Update DNS/Cloudflare to point the storefront hostname to `orbis-web` if not already done.
- Revoke any `TEBEX_WEBHOOK_SECRET` keys that no longer have an active receiver.

---

### Step 11: Deploy `orbis-paper-agent` (if not already on current version)

```bash
cd orbis-paper-agent
./gradlew clean build
# Deploy jar to Paper plugins/ and restart
```

Verify `rename_player` action handler is active (required for Phase 5 premium name takeover).

---

### Step 12: Final health check across all services

```bash
# orbis-bot
curl -i https://cloud.your-domain.net/health
# Expect: 200 {"status":"ok"}

# orbis-host-agent (from local host)
curl -i http://127.0.0.1:8091/health
# Expect: 200

# orbis-web
# Load the storefront and admin pages in browser
# Confirm: no /api/auth/error redirects
```

---

## Section 4 — New Config Keys Reference (HYBRID_AUTH era)

| Service | Key | Default | Required | Notes |
|---|---|---|---|---|
| orbis-velocity-link `config.toml` | `identity_mode` | (none) | ✅ | Set to `canonical` |
| orbis-velocity-link `config.toml` | `offline_identity_strategy` | (none) | ✅ | Set to `name_lower` |
| orbis-velocity-link `config.toml` | `floodgate_enabled` | `true` | ✅ | Set `false` if no Geyser |
| orbis-velocity-link `config.toml` | `bedrock_prefix` | `.` | No | Change only if Floodgate prefix is customized |
| orbis-velocity-link `config.toml` | `auth_resolve_path` | `/api/auth/resolve` | No | Override if using a custom API path |
| orbis-velocity-link `config.toml` | `auth_cache_ttl_seconds` | `600` | No | Auth type cache TTL |
| orbis-velocity-link `config.toml` | `auth_cache_max_size` | `10000` | No | Max cache entries; oldest evicted |
| orbis-velocity-link `config.toml` | `auth_challenge_path` | `/api/auth/challenge` | No | |
| orbis-velocity-link `config.toml` | `auth_challenge_status_path_template` | (built-in) | No | |
| orbis-velocity-link `config.toml` | `challenge_poll_seconds` | `3` | No | |
| orbis-velocity-link `config.toml` | `challenge_timeout_seconds` | `300` | No | |
| orbis-velocity-link `config.toml` | `limbo_server` | `limbo` | No | Must match Velocity backend name |
| orbis-velocity-link `config.toml` | `allowed_limbo_commands` | `link,discord,survival` | No | |
| orbis-velocity-link `config.toml` | `strip_chat_signatures` | `true` | ✅ | Required when `enforce-secure-profile=false` |
| orbis-bot `.env` | `REQUIRE_KEY_ID` | `true` | ✅ | Enforce keyring-based auth |
| orbis-bot `.env` | `ALLOW_LEGACY_SIG` | `false` | ✅ | Disable legacy shared-secret fallback |
| Paper `paper-global.yml` | `enforce-secure-profile` | `true` (Paper default) | ✅ | Must be `false` for cracked players |

---

## Section 5 — Rollback Plan (full rollback)

If anything goes wrong and you need to fully revert to the pre-HYBRID_AUTH state:

1. Stop orbis-bot, Velocity, and Paper servers.
2. Restore the SQLite database backup.
3. Revert `orbis-velocity-link/config.toml` to the backed-up version.
4. Swap the old orbis-velocity-link plugin jar back into Velocity `plugins/`.
5. Revert `enforce-secure-profile` to `true` on all Paper backends.
6. Restart in order: orbis-bot → Velocity → Paper servers → orbis-web.
7. Verify `/health` endpoints return 200.

Note: the `identity_key` column on the `access` table is additive and safe; reverting the DB backup handles this completely.

---

## Section 6 — Post-Migration Smoke Test Checklist

- [ ] Java Premium player connects successfully (Mojang auth, no limbo hold).
- [ ] Bedrock/Geyser player connects successfully (Floodgate prefix, no spoof kick).
- [ ] Cracked/linked player connects, receives Discord DM, approves, reaches survival.
- [ ] Cracked/linked player connects again from same IP → auto-approved (no DM).
- [ ] Cracked/unlinked player connects → held in limbo → `/link` command works → `/discord` works.
- [ ] Java player spoofing a `.` prefix username → kicked immediately.
- [ ] `/premium claim` Discord command available in Discord server.
- [ ] `/rename` Discord command available in Discord server.
- [ ] `orbis-web` storefront loads without errors.
- [ ] `orbis-web` admin panel loads without errors.
- [ ] `orbis-tebex-storefront` is fully shut down and no longer receiving traffic.
- [ ] `GET /health` on orbis-bot returns 200.
- [ ] `GET /health` on orbis-host-agent returns 200.
- [ ] orbis-paper-agent logs show no auth/signature errors.

---

## Section 7 — Known Gotchas and Edge Cases

- **Clock skew**: `SIG_MAX_SKEW_SECONDS` (orbis-bot) and `ORBIS_SIG_MAX_SKEW_SECONDS` (host-agent) default to 90s. If Velocity/Paper hosts have clock drift > 90s, signatures will be rejected. Use NTP/chrony on all hosts.
- **Mojang API rate limits**: During the first minutes after Velocity restart, all players not in the DB cache trigger Mojang API lookups. High-traffic restarts can hit 429s. The system fails-closed on 429 (kicks the player). Stagger restarts or warm the cache.
- **PicoLimbo not reachable**: If the `limbo` backend is down when a cracked player connects, Velocity will fail to route them and may kick with a generic error. Ensure PicoLimbo is started BEFORE Velocity.
- **Stale Discord DM buttons**: If a cracked player re-connects while a Discord DM challenge is still pending, the old buttons are automatically rendered inert (new `challenge_id` overwrites the old one). Instruct players not to click old DM buttons.
- **Identity key back-fill gaps**: Players who have never Discord-linked will have `identity_key = NULL` in the `access` table. This is expected. They will be assigned an `identity_key` upon their next successful link.
- **`orbis-web` Tebex webhook**: If `TEBEX_WEBHOOK_SECRET` is still configured in orbis-bot but no Tebex storefront is sending webhooks, this is harmless but should be cleaned up to avoid confusion.
