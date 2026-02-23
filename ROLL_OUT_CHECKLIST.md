# Rollout Checklist (Production)

Canonical reference: `docs/USER_GUIDE.md`.

## Preflight
- [ ] Runtime secrets are externalized (`/etc/orbis/*` or secret manager), not git-tracked.
- [ ] Cloud base URL and TLS are reachable from web/proxy/paper hosts.
- [ ] Key IDs and shared secrets are aligned by intended scope.
- [ ] Environment separation validated (prod vs dev/local).

## Cloud (orbis-bot)
- [ ] `.env`/injected env includes required auth + DB + Tebex values.
- [ ] Service unit uses absolute executable paths.
- [ ] `GET /health` is healthy.
- [ ] No repeated `203/EXEC` or auth signature failures in logs.

## Velocity Link
- [ ] Latest jar deployed.
- [ ] `key_id/shared_secret` matches Cloud keyring.
- [ ] Access/link checks pass for test player.

## Paper Agent
- [ ] Latest jar deployed.
- [ ] `serverName` exactly matches Cloud target routing.
- [ ] Action poll + ACK confirmed.
- [ ] No scheduler/context violations in logs.

## Web (orbis-web)
- [ ] Migrations applied.
- [ ] Login + admin routes work.
- [ ] Signed Cloud calls succeed.
- [ ] OWNER control features (if enabled) require step-up auth.

## End-to-end proof
- [ ] Discord account link completes.
- [ ] Test purchase/admin trigger creates action.
- [ ] Action executes on target server and ACKs back.
- [ ] Audit/event trail exists for the full transaction.

## Regression checks (known incidents)
- [ ] `systemd` startup clean, no `status=203/EXEC`.
- [ ] `git pull` does not modify production runtime env files.
