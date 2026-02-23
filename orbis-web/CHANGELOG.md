# orbis-web Changelog

## Unreleased

- Fixed MFA privilege-session lookup to fail closed when Prisma client does not expose the `privilegeSession` delegate, preventing `JWTSessionError` crashes in session callback paths.
- Expanded configuration docs for Cloudflare + Spaceship DNS, `AUTH_URL` requirements, and Discord OAuth callback setup to prevent Auth.js configuration redirect failures.

## 2026-02 Documentation Refresh

- Updated docs to align with unified Orbis system architecture.
- Clarified role of webstore/admin layer relative to Cloud and game plugins.
- Added `/admin/control/config` admin page for desired vs applied config comparison.
