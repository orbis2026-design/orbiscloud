# orbis-bot Configuration

## Core runtime
- `DISCORD_TOKEN`, `GUILD_ID`, role IDs.
- `API_BIND_HOST`, `API_BIND_PORT`.
- `DB_PATH` for sqlite persistence.

## Auth/signing
- `REQUIRE_KEY_ID=true` recommended.
- `ALLOW_LEGACY_SIG=false` recommended.
- `ORBIS_KEYRING_JSON` as source of scoped key credentials.

## Replay/security tuning
- `SIG_MAX_SKEW_SECONDS` (clock drift tolerance).
- `NONCE_TTL_SECONDS` (replay window memory).
- `NONCE_DB_MODE` (`buffered` recommended baseline).

## Commerce/webhooks
- `TEBEX_WEBHOOK_SECRET`.
- `TEBEX_REQUIRE_CUSTOM_UUID=true` for storefront-controlled fulfillment.
