# orbis-paper-agent Changelog

## 2026-02 Build Hardening Slice
- Migrated project build to Gradle Kotlin DSL (`build.gradle.kts`).
- Added stricter legacy scheduler guardrail with file/line reporting.
- Wired guardrail into `check` for CI/build fail-fast enforcement.
- Refreshed scheduling docs with intake/audit + scheduler context map.

## Unreleased
- Added signed config bundle fetch/verify/report loop and runtime-safe config updates.
- Added config hash/version reporting to Orbis Cloud.
