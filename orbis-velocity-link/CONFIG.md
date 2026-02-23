# orbis-velocity-link Configuration

`config.toml` controls:
- Cloud endpoint/base URL.
- Keyed signature auth (`key_id`, `shared_secret`).
- Path templates for access/link/actions/social endpoints.
- Player-facing message prefix/text.

## Signing reliability notes
- Keep `key_id` + `shared_secret` aligned with Orbis Cloud keyring scopes.
- Signature v2 uses canonical payload signing; secret/key drift will appear as auth failures.
- During key rotation, stage new key IDs before retiring old ones.
