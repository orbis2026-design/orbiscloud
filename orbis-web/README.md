# orbis-web

Next.js storefront + admin/owner UI for Orbis network operations.

## Role in the stack
- Player-facing webstore and account features.
- Admin/owner control surface.
- Signed integration calls into Orbis Cloud.

## Primary docs
- Canonical guide: `../docs/USER_GUIDE.md`
- Build/setup: `../docs/BUILD_AND_SETUP.md`
- Config matrix: `../docs/CONFIG_KNOBS.md`

## Cohesion note
`orbis-web` is the intended single website surface for storefront + operations; Cloud and plugins execute authoritative game-side effects.


## OAuth quick diagnosis
If `Login with Discord` lands on `http://localhost:3000/api/auth/error?error=Configuration` in production, verify:
- `NEXTAUTH_URL=https://playorbis.org`
- `DISCORD_CLIENT_ID`/`DISCORD_CLIENT_SECRET` are set
- Discord redirect URI includes `https://playorbis.org/api/auth/callback/discord`
- DNS/SSL path (Spaceship -> Cloudflare -> Hetzner) resolves to the same public origin
