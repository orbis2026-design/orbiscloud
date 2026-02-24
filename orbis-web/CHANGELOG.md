# orbis-web Changelog

## Unreleased

- Added control-plane operability features: managed secret-source metadata, keyring-based active/accepted key IDs, break-glass TTL checks for destructive actions, control audit logging, and admin control panel visibility for key IDs/rotation/scope coverage.
- Added `pnpm db:repair` universal Prisma repair script (`migrate deploy` + optional `db push` fallback + status check) and wired `db:first-run` to use it.
- Owner layout now redirects to `/owner/verify?next=/owner` when step-up is required instead of surfacing a raw error page.
- Hardened owner MFA lookup behavior: missing Prisma schema/table/column errors around `privilegeSession.findFirst` now return no active privilege with structured warnings, and session callback failures now force `ownerStepUpRequired=true` instead of throwing.
- Added deployment/startup guidance to run `pnpm prisma:deploy` as a migration prerequisite and documented startup warnings when MFA privilege-session schema is absent.
- Fixed MFA privilege-session lookup to fail closed when Prisma client does not expose the `privilegeSession` delegate, preventing `JWTSessionError` crashes in session callback paths.
- Expanded configuration docs for Cloudflare + Spaceship DNS, `AUTH_URL` requirements, and Discord OAuth callback setup to prevent Auth.js configuration redirect failures.

## 2026-02 Documentation Refresh

- Updated docs to align with unified Orbis system architecture.
- Clarified role of webstore/admin layer relative to Cloud and game plugins.
- Added `/admin/control/config` admin page for desired vs applied config comparison.
