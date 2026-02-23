# orbis-paper-agent

Paper 1.21.11 backend execution plugin for Orbis Cloud.

## Role in the stack
- Polls Cloud for actions routed to this server.
- Executes approved commands/macros safely.
- Acknowledges results for control-plane observability.

## Compatibility stance
Designed for Paper + Folia scheduler discipline via `OrbisSchedulers`.

## Build baseline
- Java 21 toolchain.
- Gradle Kotlin DSL build (`build.gradle.kts`).
- Legacy scheduler guardrail task (`forbidLegacySchedulers`) runs as part of `check`.

## Signed Config Distribution
The agent fetches a signed config bundle from Orbis Cloud, validates `keyId` + signature, applies safe runtime fields, and reports active `configHash`/`configVersion`.
