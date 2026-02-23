# Orbis Paper Agent

Paper 1.21.11 backend agent for Orbis Cloud with Folia-safe scheduling via `OrbisSchedulers`.

## Highlights
- Polls Orbis Cloud for actions and ACKs results.
- Uses global/async/region/entity scheduler contexts (no legacy Bukkit scheduler APIs).
- Supports configurable chat/message prefix and command messages in `config.yml`.
