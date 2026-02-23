# orbis-web Configuration

Typical `.env` categories:
- App/auth (`NEXTAUTH_*`, Discord OAuth credentials).
- Database (`DATABASE_URL`, Prisma).
- Cloud integration (`ORBIS_CLOUD_BASE_URL`, signing credentials).
- Commerce provider tokens/secrets.

## Critical auth/OAuth settings
- `NEXTAUTH_URL` must be your public HTTPS origin in production (e.g. `https://playorbis.org`).
- `DISCORD_CLIENT_ID` and `DISCORD_CLIENT_SECRET` must be set.
- Discord OAuth2 redirect URI must include:
  - `https://playorbis.org/api/auth/callback/discord`

If these are mismatched, `Login with Discord` can redirect to
`/api/auth/error?error=Configuration` or incorrect localhost URLs.

## Cloudflare + Spaceship DNS baseline
- Domain NS delegated at Spaceship to Cloudflare nameservers.
- DNS records in Cloudflare:
  - `A @ -> <Hetzner_VPS_IP>` (proxied)
  - `A store -> <Hetzner_VPS_IP>` (proxied, if used)
- SSL/TLS mode: **Full (strict)**.
- Ensure reverse proxy forwards `Host` and `X-Forwarded-Proto=https`.

Use deployment secret stores for production values; avoid committing runtime env files.
