# orbis-web Changelog

## 2026-02 Auth hardening + DNS/OAuth ops notes
- Added defensive privilege-session helper (`src/lib/mfa.ts`) so missing Prisma delegate/schema drift does not crash NextAuth session callbacks.
- Session callback now sets `privilegeActive` fail-closed instead of throwing JWT session errors.
- Added optional `ALLOWED_DEV_ORIGINS` wiring in `next.config.ts` to support explicit dev-origin allowlisting.
- Updated env/docs for Cloudflare + Spaceship + Discord OAuth callback configuration and localhost misroute troubleshooting.

## 2026-02 Documentation Refresh
- Updated docs to align with unified Orbis system architecture.
- Clarified role of webstore/admin layer relative to Cloud and game plugins.
