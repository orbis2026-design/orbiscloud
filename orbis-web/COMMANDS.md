# orbis-web Operations

No in-game commands.

Operational actions are performed through:
- Web UI routes and server actions.
- API endpoints consumed by browser/admin clients.
- Background tasks bound to request lifecycle and database operations.

## Owner secret/key APIs
- `GET /api/admin/secrets?scope=<optional>`: list encrypted records (no plaintext).
- `POST /api/admin/secrets`: upsert encrypted secret record.
- `POST /api/admin/signature-keys/rotate`: create/rotate signature key and stored shared secret.
- `POST /api/admin/signature-keys/revoke`: revoke a signature key record.
