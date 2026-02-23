# orbis-web

Next.js storefront + admin UI for Orbis network operations.

## Role in the stack
- Player-facing webstore and account features.
- Admin/studio tooling.
- Signed integration calls into Orbis Cloud.
- Owner-managed secret/key vault for signature material rotation.

## Secret subsystem
- Encrypted secrets are stored in `SecretRecord` using envelope encryption (master key + per-record DEK).
- Signature key lifecycle is tracked in `SignatureKeyRecord` (`ACTIVE` / `ROLLING` / `REVOKED`).
- Admin APIs:
  - `GET/POST /api/admin/secrets`
  - `POST /api/admin/signature-keys/rotate`
  - `POST /api/admin/signature-keys/revoke`
- Audit logs include correlation IDs and key-rotation lineage (`oldKeyId`, `newKeyId`) without storing plaintext secret values.

## Cohesion notes
When correctly configured, orbis-web provides commerce/control UX while Cloud + plugins enforce and execute game-side effects.
