# Configuration Matrix

## orbis-bot (`.env`)
Critical:
- `DISCORD_TOKEN`, `GUILD_ID`, role IDs.
- `API_BIND_HOST`, `API_BIND_PORT`.
- `API_SHARED_SECRET` (legacy fallback).
- `REQUIRE_KEY_ID`, `ALLOW_LEGACY_SIG`, `ORBIS_KEYRING_JSON`.
- `SIG_MAX_SKEW_SECONDS`, `NONCE_TTL_SECONDS`, `NONCE_DB_MODE`.
- `DB_PATH`.
- Tebex controls: `TEBEX_WEBHOOK_SECRET`, `TEBEX_REQUIRE_CUSTOM_UUID`.

## orbis-velocity-link (`config.toml`)
- Cloud base URL.
- `key_id`, `shared_secret`.
- Access/link/action polling templates.
- Maintenance and player-facing message options.

## orbis-velocity-link — Hybrid Auth (`config.toml`)
- `identity_mode` (`canonical` recommended)
- `offline_identity_strategy` (`name_lower` recommended)
- `floodgate_enabled` (default `true`)
- `bedrock_prefix` (default `.`)
- `auth_resolve_path` (default `/api/auth/resolve`)
- `auth_cache_ttl_seconds` (default `600`)
- `auth_cache_max_size` (default `10000`) — hard cap on cache entries; oldest evicted when exceeded
- `auth_challenge_path` (default `/api/auth/challenge`)
- `auth_challenge_status_path_template`
- `challenge_poll_seconds` (default `3`)
- `challenge_timeout_seconds` (default `300`)
- `limbo_server` (default `limbo`)
- `allowed_limbo_commands` (default `link,discord,survival`)
- `strip_chat_signatures` (default `true`) — required with `enforce-secure-profile=false` on Paper backends

## orbis-paper-agent (`config.yml`)
- `apiBaseUrl`, `serverName`, `keyId`, `sharedSecret`.
- Polling and heartbeat intervals.
- Command allow/deny lists and macro definitions.
- Join gate / whitelist API controls.

## orbis-web (`.env`)
- Database URL, auth secrets, provider credentials.
- Cloud base URL + signed request credentials.
- Tebex/storefront credentials.

## Drift prevention checklist
- Keep one source of truth per secret.
- Rotate secrets by key ID, not globally.
- Validate server name routing before production rollout.
- Never store production `.env` directly in git-tracked files.
