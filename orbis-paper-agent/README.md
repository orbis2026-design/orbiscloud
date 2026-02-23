# orbis-paper-agent

Paper 1.21.11 backend execution plugin for Orbis Cloud.

## Role in the stack
- Polls Cloud for actions routed to this server.
- Executes approved commands/macros safely.
- Acknowledges results for control-plane observability.

## Compatibility stance
Designed for Paper with Folia-safe scheduler discipline via `OrbisSchedulers`.
