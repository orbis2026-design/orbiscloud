# orbis-web Configuration

Typical `.env` categories:
- App/auth (`NEXTAUTH_*`, OAuth credentials).
- Database (`DATABASE_URL`, Prisma).
- Cloud integration (`ORBIS_CLOUD_BASE_URL`, signing credentials).
- Owner vault encryption (`ORBIS_VAULT_MASTER_KEY`, optional `ORBIS_VAULT_MASTER_KEY_VERSION`).
- Commerce provider tokens/secrets.

## Vault env vars
- `ORBIS_VAULT_MASTER_KEY`: base64-encoded 32-byte AES key sourced from VPS secret store.
- `ORBIS_VAULT_MASTER_KEY_VERSION`: optional integer version label to stamp encrypted records (default `1`).

Use deployment secret stores for production values; avoid committing runtime env files.
