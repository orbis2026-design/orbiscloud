# orbis-web

Next.js storefront + admin UI for Orbis network operations.

## Role in the stack

- Player-facing webstore and account features.
- Admin/studio tooling.
- Signed integration calls into Orbis Cloud.

## Cohesion notes

When correctly configured, orbis-web provides commerce/control UX while Cloud + plugins enforce and execute game-side effects.

### Admin Config Control

Use `/admin/control/config` to compare desired bundle versions with node-reported applied versions/hashes.

## Host control API

`/api/admin/control/service/{host}/{name}/{action}` brokers signed calls to host agents for `status|restart|stop|disable`.

Required env for brokering:

- `ORBIS_CONTROL_AGENT_URLS_JSON` (JSON map of host -> agent base URL)
- `ORBIS_CONTROL_KEY_ID`
- `ORBIS_CONTROL_SECRET`
- `ORBIS_CONTROL_STEP_UP_TOKEN`
- `ORBIS_CONTROL_CONFIRM_TOKEN`
- `ORBIS_CONTROL_STEP_UP_MAX_AGE_SECONDS` (optional)

## Edge/DNS expectations

Production web auth assumes:

- DNS is managed at Spaceship (or delegated equivalent) for the public web hostname.
- Cloudflare fronts the hostname with valid TLS and forwards host/proto headers.
- `AUTH_URL` is set to the HTTPS public origin (not localhost).

For full OAuth and DNS steps, see `CONFIG.md` in this package.
