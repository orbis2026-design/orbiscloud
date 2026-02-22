# Configuration Guide

Key options in `src/main/resources/config.toml`:

- `link_autosend_server` (string)
  - Server id to connect linked players to automatically from `/link` flows.
  - Set to `""` to disable auto-send.
- `link_grant_group` (string)
  - LuckPerms group name to add when link completes or when `/link` detects linked status.
  - Set to `""` to disable group grants.
- `shared_secret`
  - Must match OrbisBot API secret.
- `orbis-signature-key`
  - Unchanged. Keep existing signing configuration as-is.
