# Configuration Matrix

For full operational context, use `docs/USER_GUIDE.md`.

## orbis-bot (`.env` / injected env)
Critical:
- Discord/auth: `DISCORD_TOKEN`, `GUILD_ID`, role IDs.
- API bind: `API_BIND_HOST`, `API_BIND_PORT`.
- ORBIS auth: `REQUIRE_KEY_ID`, `ALLOW_LEGACY_SIG`, `ORBIS_KEYRING_JSON`, `API_SHARED_SECRET` (legacy fallback).
- Signature hardening: `SIG_MAX_SKEW_SECONDS`, `NONCE_TTL_SECONDS`, `NONCE_DB_MODE`.
- Persistence: `DB_PATH`.
- Tebex: `TEBEX_WEBHOOK_SECRET`, `TEBEX_REQUIRE_CUSTOM_UUID`.

## orbis-velocity-link (`config.toml`)
- `botBaseUrl`
- `key_id`, `shared_secret`
- Access/link/action paths + poll intervals
- Maintenance permissions and user-facing messages

## orbis-paper-agent (`config.yml`)
- `apiBaseUrl`, `serverName`
- `keyId`, `sharedSecret`
- Polling/heartbeat intervals
- Command allowlist/denylist/macro controls

## orbis-web (`.env` / injected env)
- `DATABASE_URL`
- `NEXTAUTH_URL`, `NEXTAUTH_SECRET`
- Discord OAuth credentials (`DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`)
- Optional dev proxy allowlist: `ALLOWED_DEV_ORIGINS`
- ORBIS cloud integration: `ORBIS_CLOUD_BASE_URL`, `ORBIS_STOREFRONT_KEY_ID`, `ORBIS_STOREFRONT_SECRET`
- Tebex credentials

## Owner panel baseline config requirements
- Dedicated OWNER allowlist source (Discord IDs or equivalent identity binding).
- 2FA secret storage strategy (encrypted at rest).
- Distinct key scopes for storefront traffic vs owner-control traffic.

## Drift prevention checklist
- Keep one source of truth per secret.
- Rotate secrets by key ID, not global replacement.
- Keep `serverName` and route targets consistent across Cloud/Velocity/Paper.
- Do not track production env files in git.
