# Orbis Configuration Knobs

This document describes the primary configuration controls (env + plugin config).
Use the interactive configurator (`tools/configure_orbis.py`) to generate safe defaults.

---

## Orbis Cloud (.env)

### Identity + security
- `ORBIS_KEYRING_JSON`  
  JSON map of keyId → { secret, scopes, servers }. This replaces the “one shared secret” model.
- `REQUIRE_KEY_ID`  
  If true, all signed endpoints require `X-Orbis-KeyId`.
- `ALLOW_LEGACY_SIG`  
  If true, requests without keyId use `API_SHARED_SECRET`. Recommended only for migration windows.

### Anti-replay tolerances
- `NONCE_DB_MODE`  
  `buffered` (default) writes nonces to SQLite in batches to reduce commit pressure. `full` does strict DB-claim per request (slow). `off` disables DB persistence and uses memory only.

- `SIG_MAX_SKEW_SECONDS`  
  Acceptable clock skew. Recommended:
  - **120** for normal deployments with NTP
  - **180** if you have unstable clocks / bursty hosts
- `NONCE_TTL_SECONDS`  
  How long to remember nonces (replay protection). Recommended:
  - **300–600** typical
  - **900** if you observe legitimate retries across longer windows

### Tebex webhook security
- `TEBEX_WEBHOOK_SECRET`  
  Secret used to verify Tebex webhook signatures.
- `TEBEX_IP_ENFORCE` and `TEBEX_ALLOWED_IPS`  
  Optional IP allowlist.
- `TEBEX_REQUIRE_CUSTOM_UUID`  
  **If true:** reject all fulfillment that doesn't include `custom.orbis_uuid`.
  This enforces “storefront-only checkout”.

---

## Storefront (.env)

- `TEBEX_WEBSTORE_TOKEN`  
  Tebex headless account token.
- `PUBLIC_BASE_URL`  
  Used for basket callback URLs and internal redirects.
- `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`  
  Discord OAuth app for user login (Storefront).
- `NEXTAUTH_URL`, `NEXTAUTH_SECRET`  
  NextAuth/Auth.js config.
- `ORBIS_CLOUD_BASE_URL`  
  URL to Orbis Cloud API.
- `ORBIS_STOREFRONT_KEY_ID`, `ORBIS_STOREFRONT_SECRET`  
  Storefront’s keyId and secret (must match Cloud keyring).

---

## Velocity Link (config.toml)

- `bot_base_url`  
  Orbis Cloud base URL.
- `key_id`  
  KeyId used by proxy (recommend `proxy`).
- `shared_secret`  
  Secret for the proxy keyId. Must match Cloud keyring secret.
- Path templates  
  You can redirect endpoints without code changes:
  - access check templates
  - action polling templates
  - social templates

---

## Paper Agent (config.yml)

- `apiBaseUrl`  
  Orbis Cloud base URL.
- `serverName`  
  The action queue target server name (must match Cloud action routing).
- `keyId`  
  KeyId used by this agent (recommend `agent-survival`).
- `sharedSecret`  
  Secret for this keyId.

- Macros  
  A safe, configurable way to implement most “deliverables” without custom plugins.

---

## Are the current signature timeouts too generous?

Current defaults in the bundle:
- `SIG_MAX_SKEW_SECONDS=120` (3 minutes)
- `NONCE_TTL_SECONDS=600` (15 minutes)

These are **generous**, but not automatically unsafe because:
- replay is blocked by nonce reuse (even inside skew window)
- signature requires the per-key secret

Trade-offs:
- Larger skew tolerates clock drift and slow environments.
- Larger nonce TTL increases DB memory/IO slightly (SQLite writes).

Recommended baseline:
- **120 / 600** if your systems have stable time (NTP) and normal latency.
- Use **180 / 900** only if you observe legitimate rejects due to drift.

If you want to tighten further:
- add NTP on all hosts
- keep skew near 60–90 seconds



### Paper Agent command throttle
- `commandThrottle.enabled` (default `true`): gate command execution through a main-thread queue.
- `commandThrottle.maxCommandsPerTick` (default `1`): how many commands execute each tick.
- `commandThrottle.maxQueueSize` (default `200`): backpressure cap.
- `commandThrottle.commandTimeoutSeconds` (default `15`): how long action execution waits.


### Cloud rate limiting
Cloud enforces per-keyId rate limits and a per-UUID cap for `/linkcode/status/{uuid}` to prevent polling abuse while allowing many concurrent link flows.
