# orbis-web Configuration

## Runtime environment groups

Typical `.env` categories:

- App/auth (`AUTH_SECRET`, `AUTH_URL`, OAuth credentials).
- Database (`DATABASE_URL`, Prisma).
- Cloud integration (`ORBIS_CLOUD_BASE_URL`, signing credentials).
- Commerce provider tokens/secrets.

Use deployment secret stores for production values; avoid committing runtime env files.

## Discord OAuth + public domain checklist (Cloudflare + Spaceship)

If Discord login redirects to `http://localhost:3000/api/auth/error?error=Configuration`, verify every step below.

### 1) DNS at Spaceship

- Create/verify the authoritative DNS zone for your public web host (for example `store.playorbis.org`).
- Point the hostname to the origin that serves `orbis-web`:
  - `A` record to origin IPv4, or
  - `CNAME` record to a managed host target.

### 2) Proxy + TLS at Cloudflare

- Ensure the DNS record is present in Cloudflare and proxied (orange cloud) when you want Cloudflare edge protection.
- SSL/TLS mode should be `Full (strict)` once origin certificates are valid.
- Confirm the public app is reachable at `https://<your-hostname>`.

### 3) Auth.js/NextAuth production URL variables

Set these in the `orbis-web` runtime environment:

- `AUTH_SECRET=<strong-random-secret>`
- `AUTH_URL=https://<your-hostname>`

Notes:

- Do **not** leave `AUTH_URL` as localhost in production.
- Keep `trustHost: true` in `src/auth.ts` so forwarded host/proto from Cloudflare are honored.

### 4) Discord Developer Portal settings

In the Discord application for Orbis Web:

- Add exact redirect URI:
  - `https://<your-hostname>/api/auth/callback/discord`
- Keep scheme/host/path exact; mismatches cause `Configuration` errors.
- Ensure `DISCORD_CLIENT_ID` and `DISCORD_CLIENT_SECRET` in runtime env match this app.

### 5) Final verification flow

- Visit `https://<your-hostname>/login`.
- Click **Login with Discord**.
- Confirm redirect goes to `discord.com/oauth2/authorize` and returns to
  `https://<your-hostname>/api/auth/callback/discord`.
- Confirm session endpoint returns valid user session and no `JWTSessionError` in logs.

## MFA/privilege-session behavior in partial DB deployments

Before deploying new web builds, run:

```bash
pnpm prisma:deploy
```

If `privilegeSession` tables/columns are absent (or Prisma delegate/schema is missing), startup emits a structured warning event and owner/admin session evaluation fails closed by setting `ownerStepUpRequired=true`.

If deployments ever drift (for example `P2021`/`P2022` missing table/column errors), run:

```bash
pnpm db:repair
```

`db:repair` runs `prisma migrate deploy` and falls back to `prisma db push` repair when needed. Disable fallback with `ORBIS_DB_REPAIR_ALLOW_DB_PUSH=false`.


## Control-plane auth contract (required scopes by hop)

The control-plane must be configured as an explicit scope contract. Missing scopes are treated as configuration errors (fail closed).

| Hop | Key ID env | Required scopes |
|---|---|---|
| `web -> cloud` | `ORBIS_STOREFRONT_KEY_ID` | `ORBIS_CLOUD_REQUIRED_SCOPES` (CSV), defaults to `storefront:linked:read,storefront:access:read` |
| `web -> host-agent` (direct) | `ORBIS_CONTROL_KEY_ID` | `ORBIS_CONTROL_KEY_SCOPES_JSON` (`{"<host>":["control:service:<host>:<service>", ...]}`) |
| `cloud -> host-agent` (proxied) | cloud service key ID (cloud runtime) | `ORBIS_CLOUD_TO_HOST_REQUIRED_SCOPES_JSON` (`{"<host>":["control:service:<host>:<service>", ...]}`) for contract visibility/diagnostics |

Example:

```dotenv
ORBIS_CLOUD_REQUIRED_SCOPES=storefront:linked:read,storefront:access:read
ORBIS_CONTROL_KEY_SCOPES_JSON={"hetzner":["control:service:hetzner:orbis-cloud.service","control:service:hetzner:orbis-web"]}
ORBIS_CLOUD_TO_HOST_REQUIRED_SCOPES_JSON={"hetzner":["control:service:hetzner:orbis-cloud.service"]}
```

## Owner access control environment variables

Owner routes and owner-sensitive actions now use a single MFA-backed authorization model.

Required:

- `ORBIS_OWNER_DISCORD_IDS` — comma-separated Discord user IDs allowed to access `/owner` and owner-sensitive actions.

Recommended:

- `OWNER_ALLOWED_IPS` — optional comma-separated source IP allowlist for owner routes/actions.
- `OWNER_MAX_RISK_SCORE` — maximum accepted numeric value from `x-orbis-risk-score` before owner access is denied.
- `MFA_ENCRYPTION_KEY` — key material used to encrypt/decrypt MFA secrets (falls back to `AUTH_SECRET` if unset).

Deprecated/removed for owner step-up:

- `OWNER_STEP_UP_CODE`
- `ORBIS_OWNER_STEP_UP_CODE`
- `ORBIS_OWNER_STEP_UP_SECRET`


## Secret source of truth + injection

Use managed secret backends as canonical source (`ORBIS_SECRET_PROVIDER=vault|ssm|kms-env`) and inject at runtime.

Recommended env model:

- `ORBIS_SECRET_PROVIDER` — `vault`, `ssm`, `kms-env`, or `env`.
- `ORBIS_SECRET_INJECTOR` — runtime injector identity (for example `vault-agent`, `ssm-sidecar`).
- `ORBIS_CONTROL_KEYRING_JSON` — JSON payload with `{ "activeKeyId": "...", "lastRotatedAt": "...", "keys": {"kid1":"secret","kid2":"secret"} }`.
- `ORBIS_STOREFRONT_KEYRING_JSON` — same model for web→cloud signing.

Fallback compatibility remains supported with `ORBIS_CONTROL_KEY_ID`/`ORBIS_CONTROL_SECRET` and `ORBIS_STOREFRONT_KEY_ID`/`ORBIS_STOREFRONT_SECRET`.

## Control break-glass controls

Destructive control actions (`restart`, `stop`, `disable`) require all of:

- `ORBIS_CONTROL_STEP_UP_TOKEN`
- `ORBIS_CONTROL_CONFIRM_TOKEN`
- `ORBIS_CONTROL_BREAK_GLASS_TOKEN`
- `x-orbis-step-up-at` and `x-orbis-break-glass-expires-at` within configured TTL windows.

TTL env knobs:

- `ORBIS_CONTROL_STEP_UP_MAX_AGE_SECONDS` (default `300`)
- `ORBIS_CONTROL_BREAK_GLASS_TTL_SECONDS` (default `120`)

## Rotation playbook (dual-key acceptance)

1. Add new key into host-agent keyring while keeping old key present.
2. Publish web keyring with new key as `activeKeyId`; keep old key in accepted set.
3. Roll out web first, verify successful signed calls + audit trail.
4. Remove old key from host-agent and web keyrings (revocation).
5. Record `lastRotatedAt` in keyring payload and validate panel coverage by host.
