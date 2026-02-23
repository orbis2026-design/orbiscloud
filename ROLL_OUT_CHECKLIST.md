# Rollout Checklist (Current Stack)

## Preflight
- [ ] Confirm Java/Python/Node versions match component requirements.
- [ ] Confirm production secrets are stored outside git working tree.
- [ ] Confirm all services point to the same Cloud base URL.

## Cloud (orbis-bot)
- [ ] Validate `.env` contains keyring and Tebex settings.
- [ ] Start service and verify `/health`.
- [ ] Confirm Discord bot login success.
- [ ] Confirm webhook signature validation works.

## Velocity Link
- [ ] Deploy latest jar.
- [ ] Verify `key_id/shared_secret` pair matches Cloud keyring.
- [ ] Run link/access flow with a test account.

## Paper Agent
- [ ] Deploy latest jar.
- [ ] Verify `serverName` routing matches Cloud action target.
- [ ] Validate action poll + ACK cycle.
- [ ] Verify no scheduler violations in logs.

## Web (orbis-web)
- [ ] Apply migrations.
- [ ] Validate auth + store operations.
- [ ] Confirm signed Cloud calls from web succeed.

## End-to-end proof
- [ ] Link Discord + Minecraft account.
- [ ] Create purchase/command trigger.
- [ ] Observe action queue creation.
- [ ] Observe paper-agent execution and ACK.

## Regression checks for reported issues
- [ ] Bot service unit starts clean (no `203/EXEC`).
- [ ] `git pull` does not overwrite production env (externalized env + `.gitignore` policy).
