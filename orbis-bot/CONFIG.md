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

## Economy scope contract (minimum)
- `economy:read` — read balances (`GET /api/economy/{uuid}`).
- `economy:write` — mutate balances (`POST /api/economy/transaction`).

## `ORBIS_KEYRING_JSON` examples
Use a dedicated key per client/integration and grant only the scopes that client needs.

```env
ORBIS_KEYRING_JSON={"OrbisPaperAgent":{"secret":"REPLACE_WITH_RANDOM_64CHARS","scopes":["agent:*","player:*","economy:read","economy:write"],"servers":["survival"]},"economy-readonly-dashboard":{"secret":"REPLACE_WITH_RANDOM_64CHARS","scopes":["economy:read","status:read"],"servers":[]}}
```

## Least-privilege recommendations
- Avoid `*` and broad wildcards unless operationally required.
- Prefer explicit scopes (`economy:read`, `economy:write`) over namespace wildcards for premium/economy paths.
- Use one key per service (proxy, agent, storefront, dashboards); never share keys across trust boundaries.
- Bind agent keys to explicit `servers` where possible to reduce blast radius.
- Keep `REQUIRE_KEY_ID=true` and `ALLOW_LEGACY_SIG=false` in production.

## Key rotation (no/low downtime)
1. Create a new key entry (new keyId + secret) in `ORBIS_KEYRING_JSON` with the same or tighter scopes.
2. Deploy config to `orbis-bot` and reload/restart the service.
3. Update the client to send `X-Orbis-KeyId` + signatures using the new secret.
4. Verify traffic succeeds and old key traffic drops to zero.
5. Remove the old key from `ORBIS_KEYRING_JSON` and redeploy.
6. Repeat on a regular cadence and after any suspected credential exposure.

