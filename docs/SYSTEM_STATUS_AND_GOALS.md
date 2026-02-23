# System Status, Strengths, and Gaps

## Cohesion verdict
**Yes — the stack can operate as a cohesive Minecraft network backend + webstore** when key IDs/secrets/server routing are aligned across services.

## Strong points
- Signed requests + key IDs + scoped permissions in Cloud.
- Action queue decouples trigger surfaces from game-server execution.
- Paper/Folia scheduler discipline exists via `OrbisSchedulers` patterns.
- Multi-surface operations (Discord + Web + Velocity + Paper).

## Points of failure
- Config drift across key IDs/secrets/base URLs/server names.
- Service manager drift (bad `ExecStart`, wrong workdir, missing env injection).
- Webhook identity assumptions (missing `orbis_uuid` leads to safe reject).
- Single-file cloud service (`orbis-bot/bot.py`) raises regression blast radius.

## Performance concerns
- SQLite contention at higher webhook + action + polling concurrency.
- Polling intervals too aggressive on proxy/agent.
- Unbounded queue growth and admin list operations.

## Owner-control panel target state
Implement `orbis-web` OWNER panel as a unified control plane with:
1. 2FA step-up for privileged controls.
2. Key/secret vault + key rotation workflows (with ORBIS key-id model retained).
3. Signed remote service control APIs for allowed operations.
4. Unified status + trace dashboards across cloud/proxy/paper/web.
5. Immutable audit records for every privileged change.

## Next milestones
1. Reliability: service templates + startup/config self-check endpoints.
2. Security: owner step-up auth + scoped key rotation runbook.
3. Observability: end-to-end action tracing and SLO reporting.
4. Scalability: migrate high-churn state from SQLite when load requires.
