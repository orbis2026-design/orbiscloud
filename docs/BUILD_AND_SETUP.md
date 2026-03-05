# Build and Setup (Production-Oriented)

> Note: the repository is in active production. The offline/cracked identity migration is complete — see `docs/HYBRID_AUTH_ROADMAP.md` and `docs/OFFLINE_MODE_MIGRATION.md` for reference. For hybrid auth config requirements, see the velocity-link setup section below and `docs/CONFIG_KNOBS.md`.

## 1) Prerequisites
- Java 21 (Velocity + Paper plugins).
- Python 3.11+ (orbis-bot; 3.12 recommended).
- Node 20+ and pnpm for orbis-web.
- SQLite filesystem persistence for orbis-bot.
- Reverse proxy/TLS for public endpoints.

## 2) Service bootstrap order
1. **orbis-bot** (Cloud API + Discord bot)
2. **orbis-host-agent** (owner-control host operations)
3. **orbis-velocity-link** (proxy edge)
4. **orbis-paper-agent** (backend execution)
5. **orbis-web** (public/admin webstore)

This order ensures API availability before edge/game consumers start polling, and ensures owner-control host operations are available before owner control usage.

## 3) orbis-bot setup
```bash
cd orbis-bot
python -m venv .venv
source .venv/bin/activate  # Windows: .venv\\Scripts\\activate
pip install -r requirements.txt
cp .env.example .env  # create manually if example is absent
python bot.py
```

### systemd guidance (`status=203/EXEC`)
`203/EXEC` is usually not a bot code failure; it means systemd cannot execute the configured binary/script.

Validate:
```bash
systemctl cat orbis-bot
which python3
ls -l /absolute/path/to/orbis-bot/bot.py
```

Typical fix:
- Use absolute paths in `ExecStart`.
- Set `WorkingDirectory` to the bot folder.
- Use `EnvironmentFile=/etc/orbis-bot/orbis-bot.env` (or equivalent) for production secrets.
- Ensure executable permissions for wrapper scripts (`chmod +x`).

## 4) orbis-velocity-link setup
```bash
cd orbis-velocity-link
./gradlew clean build
```
Use only this canonical Java 21 module path for CI/release builds. Ignore anything under `orbis-velocity-link/archive/`.
Deploy resulting jar into Velocity `plugins/` and configure `config.toml` with Cloud URL/key/secret.

**Hybrid auth requirements** (all three player categories — Java Premium, Bedrock/Geyser, Cracked/Offline):
- Set `identity_mode = "canonical"` and `offline_identity_strategy = "name_lower"` in `config.toml`.
- Set `floodgate_enabled = true` if Geyser/Floodgate is installed.
- Set `strip_chat_signatures = true` (default) and ensure `enforce-secure-profile=false` in `paper-global.yml` on all backend servers to allow unsigned chat from cracked players.
- Configure `auth_resolve_path`, `auth_challenge_path`, and `auth_cache_max_size` as needed (see `docs/CONFIG_KNOBS.md`).

## 5) orbis-paper-agent setup
```bash
cd orbis-paper-agent
./gradlew clean build
```
Deploy resulting jar into Paper/Folia `plugins/` and configure `config.yml`.

## 5.5) orbis-host-agent setup

### Development commands
```bash
cd orbis-host-agent
python -m venv .venv
source .venv/bin/activate  # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn agent:APP --host 0.0.0.0 --port 8091 --reload
```

### Production commands
```bash
cd /opt/orbis/host-agent
python -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/uvicorn agent:APP --host 0.0.0.0 --port 8091
```


### 5.6) Owner control readiness checklist

Before invoking owner-control service actions, verify all of the following:

- **Service healthy:** host-agent is active and healthy.
  ```bash
  sudo systemctl status orbis-host-agent.service --no-pager
  curl -i http://127.0.0.1:8091/health
  ```
- **Key scope match:** keyring used by host-agent includes scopes for expected target operations, e.g.
  `control:service:<host>:<service>`.
- **Signed call test:** perform a real signed v2 control call from the owner-control path and confirm a `2xx` response for an allowed service operation.

Do not enable owner-control UI/actions for a host until this checklist passes.

## 6) orbis-web setup

### Development commands
```bash
cd orbis-web
pnpm install
pnpm prisma:migrate
pnpm dev
```

### Production commands
```bash
cd orbis-web
pnpm install --frozen-lockfile
pnpm prisma:deploy
# optional recovery for drifted databases (missing table/column)
pnpm db:repair
pnpm build
pnpm start
```

> Runbook requirement: always execute `pnpm prisma:deploy` before each app rollout so `MfaMethod` and `PrivilegeSession` exist before traffic is shifted.
> Enforcement: `orbis-web/package.json` now defines `prestart=pnpm prisma:deploy`, making migration deploy a hard gate for every `pnpm start` rollout.

### orbis-web production auth prerequisites
- DNS hostname is delegated from Spaceship and resolves publicly.
- Cloudflare fronts the hostname with valid HTTPS (`Full (strict)` recommended).
- Runtime secrets include:
  - `AUTH_SECRET`
  - `AUTH_URL=https://<public-web-host>`
  - `DISCORD_CLIENT_ID`
  - `DISCORD_CLIENT_SECRET`
- Discord application redirect URI includes exactly:
  - `https://<public-web-host>/api/auth/callback/discord`

If users are sent to `/api/auth/error?error=Configuration`, check `AUTH_URL` and Discord redirect URI first.

## 7) Protect production `.env` from git workflows
Recommended pattern:
- Keep runtime env files outside the repo (e.g., `/etc/orbis/*`).
- Inject with service manager (`EnvironmentFile`) or deployment platform secret store.
- Treat repo `.env*` only as local/dev templates.

## 8) Health checks
- Cloud: `GET /health` (returns `503` when required DB tables are not ready).
- Velocity/Paper: startup logs free from auth/signature errors.
- Web: load storefront/admin pages and validate API connectivity.


## 9) Documentation and troubleshooting map
- System capability/status scan: `docs/DOCUMENTATION_INDEX.md`
- Architecture + gaps: `docs/SYSTEM_STATUS_AND_GOALS.md`
- Offline/cracked migration plan: `docs/OFFLINE_MODE_MIGRATION.md`
- Module-specific command/config guides: `orbis-bot/*`, `orbis-velocity-link/*`, `orbis-web/*`
