# System Status, Strengths, and Gaps

## Cohesion verdict
**Yes — the stack can operate as a cohesive Minecraft network backend + webstore** when key IDs/secrets/server routing are aligned across services.

## Strong points
- **Security model**: signed requests + key IDs + scoped permissions in Cloud.
- **Execution decoupling**: action queue separates control-plane triggers from game-server execution.
- **Folia readiness**: paper-agent includes scheduler abstraction and context separation.
- **Multi-surface operations**: Discord + Velocity + Web can all trigger controlled backend outcomes.

## Points of failure
- **Configuration mismatch** across key IDs, secrets, base URLs, server names.
- **Process management mistakes** (e.g., systemd bad `ExecStart`, missing working directory/env).
- **Webhook assumptions** (missing required custom UUID fields causes intentional fulfillment rejects).
- **Single-file Cloud service complexity** (`orbis-bot/bot.py`) increases regression blast radius.

## Performance concerns
- SQLite contention/latency under high webhook + action + link polling load.
- Overly aggressive poll intervals on proxy and paper-agent.
- Large command queues or unbounded maintenance/list operations.

## Goals (next operational milestone)
1. Separate runtime secrets from repository-managed files entirely.
2. Add explicit deployment templates for Linux service managers.
3. Define SLOs for link latency, action execution, and webhook acceptance.
4. Continue decomposing Cloud monolith into modules without changing APIs.


## Module capability snapshot

### orbis-bot
- Cloud control-plane APIs with signed auth
- Discord automation and action queue ownership
- Policy/maintenance/access source-of-truth

### orbis-velocity-link
- Edge gating and link UX at proxy boundary
- Maintenance/bypass enforcement at join time
- Social command bridge and presence updates

### orbis-web
- Commerce + admin/operator control surfaces
- Integration broker for cloud/control calls
- Owner step-up security model

## Development-phase priority addendum
1. Complete offline/cracked identity migration with Floodgate/Geyser parity (`docs/OFFLINE_MODE_MIGRATION.md`).
2. Add reconnect intent/autosend behavior for linked users during backend restarts.
3. Keep dual identity compatibility until post-migration validation is complete.
