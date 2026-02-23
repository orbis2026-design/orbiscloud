# orbis-web Changelog

## 2026-02 Owner-Managed Secret Subsystem
- Added Prisma models/migration for `SecretRecord` and `SignatureKeyRecord` with status enums.
- Added server-only `src/lib/vault.ts` envelope encryption library (master key + wrapped per-record DEK) with checksum tamper detection.
- Added admin API endpoints for listing/upserting secrets and rotating/revoking signature keys.
- Updated Orbis Cloud signing to resolve active key IDs and secrets from rotating vault records, preserving the existing ORBIS signature protocol.
- Added audit metadata for correlation IDs and old/new key ID trails without exposing plaintext secret material.

## 2026-02 Documentation Refresh
- Updated docs to align with unified Orbis system architecture.
- Clarified role of webstore/admin layer relative to Cloud and game plugins.
