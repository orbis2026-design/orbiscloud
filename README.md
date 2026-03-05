# OrbisCloud Monorepo

OrbisCloud is a multi-service Minecraft network backend that combines:
- **orbis-bot**: Discord + FastAPI control plane and action queue.
- **orbis-velocity-link**: Velocity edge plugin for link/auth/maintenance decisions.
- **orbis-paper-agent**: Paper/Folia-compatible execution agent for in-game actions.
- **orbis-web**: Next.js webstore/admin surface.
- **orbis-host-agent**: host-local signed service control daemon (systemd/panel wrapper bridge).

This documentation set was refreshed to focus on production operations, failure handling, and cross-service cohesion.

## Quick links
- Deployment and setup: `docs/BUILD_AND_SETUP.md`
- Capability and system fit: `docs/SYSTEM_STATUS_AND_GOALS.md`
- Configuration matrix: `docs/CONFIG_KNOBS.md`
- Folia/Paper scheduler discipline: `docs/FOLIA_SUPPORT.md`
- Documentation index + coverage scan: `docs/DOCUMENTATION_INDEX.md`
- Hybrid auth implementation (all 7 phases — ✅ COMPLETE): `docs/HYBRID_AUTH_ROADMAP.md`
- Production migration guide (legacy → HYBRID_AUTH): `docs/HYBRID_AUTH_MIGRATION_GUIDE.md`
- Offline/cracked migration reference (completed): `docs/OFFLINE_MODE_MIGRATION.md`
- Operational checklist: `ROLL_OUT_CHECKLIST.md`

## Current architecture summary
1. Players authenticate/link via Velocity + Discord (through Orbis Cloud). Three player categories are supported: **Java Premium** (Mojang auth), **Bedrock/Geyser** (Floodgate), and **Cracked/Offline** (Discord 2FA challenge).
2. Purchases and admin events originate from Orbis Web or Discord workflows.
3. Orbis Cloud signs/queues actions per server target.
4. Paper Agent polls, validates, and executes action slices safely in scheduler contexts.

## Known risk themes to watch
- Service boot/runtime drift (e.g., systemd `status=203/EXEC` from invalid `ExecStart` path).
- Secret/config drift between Cloud, Velocity, Paper, Web.
- `.env` loss during deploy or git operations when env files are not isolated from git-controlled files.
- **Note**: Cracked player support requires `enforce-secure-profile=false` in `paper-global.yml` on all backend Paper servers.
- Hybrid auth config drift: new `HYBRID_AUTH`-era keys (`identity_mode`, `offline_identity_strategy`, `floodgate_enabled`, `strip_chat_signatures`, `auth_resolve_path`, `auth_challenge_path`) must be present in `orbis-velocity-link/config.toml`; missing keys silently revert to legacy behavior.

## Documentation hygiene
- `orbis-tebex-storefront/` has been **removed** from the repository. It was the deprecated Tebex-based storefront, fully superseded by `orbis-web/`.
- Canonical web surface is `orbis-web/`.


## Edge and identity routing note
- Production `orbis-web` auth is expected behind Cloudflare with DNS managed via Spaceship (or an equivalent registrar + authoritative DNS setup).
- Discord OAuth callback hostnames must match the public HTTPS web origin used by `AUTH_URL`; localhost callbacks are dev-only.

## Supported cloud auth operation modes

Orbis Cloud supports two production operation modes for storefront/control authorization (post-HYBRID_AUTH production baseline). Both modes use signed web→cloud service credentials; the difference is whether a Discord operator bearer token is also present in the session.

### 1) Operator-token mode (Discord token present)

Use this mode when an authenticated Discord operator session is expected for privileged operator workflows.

Mandatory env keys (example values):

| Key | Example value |
| --- | --- |
| `ORBIS_CLOUD_BASE_URL` | `https://cloud.example.net` |
| `ORBIS_STOREFRONT_KEY_ID` | `storefront-prod-v1` |
| `ORBIS_STOREFRONT_SECRET` | `base64:ZmFrZS1zdG9yZWZyb250LXNlY3JldA==` |
| `ORBIS_CONTROL_AGENT_URLS_JSON` | `{"alpha":"https://host-alpha.internal:8443","beta":"https://host-beta.internal:8443"}` |
| `ORBIS_CONTROL_KEY_ID` | `control-prod-v1` |
| `ORBIS_CONTROL_SECRET` | `base64:ZmFrZS1jb250cm9sLXNlY3JldA==` |
| `ORBIS_CONTROL_KEY_SCOPES_JSON` | `["control.agent.invoke","control.agent.read","control.host.direct"]` |
| `ORBIS_CLOUD_TO_HOST_REQUIRED_SCOPES_JSON` | `["control.host.direct"]` |

### 2) Service-token mode (signed web→cloud only)

Use this mode when Discord bearer tokens are intentionally absent and all calls rely on signed service credentials.

Mandatory env keys (example values):

| Key | Example value |
| --- | --- |
| `ORBIS_CLOUD_BASE_URL` | `https://cloud.example.net` |
| `ORBIS_STOREFRONT_KEY_ID` | `storefront-service-v1` |
| `ORBIS_STOREFRONT_SECRET` | `base64:ZmFrZS1zZXJ2aWNlLXN0b3JlZnJvbnQtc2VjcmV0` |
| `ORBIS_CONTROL_AGENT_URLS_JSON` | `{"alpha":"https://host-alpha.internal:8443"}` |
| `ORBIS_CONTROL_KEY_ID` | `control-service-v1` |
| `ORBIS_CONTROL_SECRET` | `base64:ZmFrZS1zZXJ2aWNlLWNvbnRyb2wtc2VjcmV0` |
| `ORBIS_CONTROL_KEY_SCOPES_JSON` | `["control.agent.invoke","control.host.direct"]` |
| `ORBIS_CLOUD_TO_HOST_REQUIRED_SCOPES_JSON` | `["control.host.direct"]` |

### Troubleshooting quick map

| Error text (example) | Likely cause |
| --- | --- |
| `Missing Discord access token` | Running an operator-only endpoint in service-token mode, or Discord session/OAuth context was not propagated. |
| `Missing required direct scope: control.host.direct` | `ORBIS_CONTROL_KEY_SCOPES_JSON` does not include the direct host scope required by `ORBIS_CLOUD_TO_HOST_REQUIRED_SCOPES_JSON`. |
| `Unknown host key` / `Unknown host target` | Host key in request is absent from `ORBIS_CONTROL_AGENT_URLS_JSON` or JSON is malformed/unreadable at boot. |
