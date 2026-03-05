# Rollout Checklist (Current Stack)

## Preflight
- [ ] Confirm Java/Python/Node versions match component requirements.
- [ ] Confirm production secrets are stored outside git working tree.
- [ ] Confirm all services point to the same Cloud base URL.

## Equivalent owner/admin environment mapping (web ↔ bot)

| Ownership concern | `orbis-web` | `orbis-bot` | Validation intent |
| --- | --- | --- | --- |
| Static owner Discord IDs | `ORBIS_OWNER_DISCORD_IDS` | `OWNER_DISCORD_IDS` | Same people must be listed in both services (comma-separated Discord IDs). |
| Admin role semantic source | Uses Cloud `/storefront/access` response (`is_admin`) and treats owner as admin for app role/session. | `ADMIN_ROLE_ID` is the Discord guild role ID for admin authorization; owners in `OWNER_DISCORD_IDS` are also treated as admin. | Ensure `ADMIN_ROLE_ID` represents the same practical operator group reflected by Cloud `is_admin`. |
| Owner override semantic | `isOwner` from Cloud and/or `ORBIS_OWNER_DISCORD_IDS` grants owner path gating (`/owner`). | `OWNER_DISCORD_IDS` grants owner-only commands and elevates admin checks. | Owner grants must match before enabling `/owner`. |

## Cloud (orbis-bot)
- [ ] Validate `.env` contains keyring and Tebex settings.
- [ ] Validate startup log includes sanitized values: `owner_id_count=<n>` and `admin_role_configured=<true|false>`.
- [ ] Start service and verify `/health`.
- [ ] Confirm Discord bot login success.
- [ ] Confirm webhook signature validation works.

## Velocity Link
- [ ] Deploy latest jar.
- [ ] Verify `key_id/shared_secret` pair matches Cloud keyring.
- [ ] Run link/access flow with a test account.

## Paper Agent
- [ ] Deploy latest jar.
- [ ] Verify `serverName` routing matches Cloud action target.
- [ ] Validate action poll + ACK cycle.
- [ ] Verify no scheduler violations in logs.

## Web (orbis-web)
- [ ] Apply migrations.
- [ ] Validate auth + store operations.
- [ ] Confirm signed Cloud calls from web succeed.
- [ ] Validate startup log includes sanitized values: `owner_id_count=<n>` and `admin_role_configured=<true|false>`.
- [ ] Open `/admin/diagnostics` (or `GET /api/admin/diagnostics`) and capture current user values:
  - `effectiveSession.discordId`
  - `effectiveSession.role`
  - `effectiveSession.isOwner`
  - `cloudAccess.is_admin`
  - `cloudAccess.is_owner`

## Owner enablement gate (must pass before enabling `/owner`)
- [ ] For at least one intended owner account, confirm diagnostics agreement:
  - `effectiveSession.discordId` exists in both `ORBIS_OWNER_DISCORD_IDS` and `OWNER_DISCORD_IDS`.
  - `effectiveSession.isOwner === true` and `cloudAccess.is_owner === true`.
  - `effectiveSession.role === "ADMIN"` and `cloudAccess.is_admin === true` (or owner override policy intentionally documented).
- [ ] If any mismatch exists, do **not** enable `/owner`; reconcile env lists and bot `ADMIN_ROLE_ID` semantics first.

## End-to-end proof
- [ ] Link Discord + Minecraft account.
- [ ] Create purchase/command trigger.
- [ ] Observe action queue creation.
- [ ] Observe paper-agent execution and ACK.

## Hybrid Auth Validation
- [ ] Java Premium player connects → verified via Mojang auth (`forceOnlineMode`).
- [ ] Bedrock/Geyser player connects with prefix → Floodgate spoof detection passes.
- [ ] Cracked player connects → Discord 2FA challenge is delivered and functional.
- [ ] Cracked player with cached IP session → auto-approved without Discord DM.
- [ ] Unlinked cracked player → held in limbo, can only use `/link`, `/discord`, `/survival`.
- [ ] `/premium claim` Discord slash command is functional.
- [ ] Chat signature stripping active (`strip_chat_signatures=true`).
- [ ] `identity_key` dual-write active on access table (verify via DB inspection).
- [ ] Auth resolve endpoint (`/api/auth/resolve`) responds within SLO.
- [ ] Mojang API fallback handles 429/timeout with fail-closed rejection.

## Regression checks for reported issues
- [ ] Bot service unit starts clean (no `203/EXEC`).
- [ ] `git pull` does not overwrite production env (externalized env + `.gitignore` policy).
