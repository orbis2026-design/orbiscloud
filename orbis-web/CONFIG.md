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

When Prisma client is generated without the `privilegeSession` model delegate, MFA privilege checks now fail closed (no active privilege session) instead of throwing runtime errors.
