# Changelog

## Unreleased
- Added `link_autosend_server` config for `/link` auto-send behavior.
- Updated `/link` to check existing link state before issuing a new code.
- Added configurable LuckPerms group application for linked users in already-linked fast path.
- Added Gradle guardrail task (`forbidLegacySchedulerUsage`) to fail build on legacy Bukkit scheduler API usage.
