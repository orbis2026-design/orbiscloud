# OrbisCloud Unified User Guide (Setup + Operations)

This is the **single operator guide** for installing, running, and maintaining the OrbisCloud stack.

---

## 1) What OrbisCloud includes
- `orbis-bot` (Python): Discord workflows + FastAPI control plane + action queue.
- `orbis-velocity-link` (Java): proxy access/link/maintenance edge behavior.
- `orbis-paper-agent` (Java): game-server action execution with Folia-safe scheduling.
- `orbis-web` (Next.js): webstore + admin/owner web interface.

### Production topology
- **Hetzner Ubuntu 24 VPS**: `orbis-bot` + `orbis-web`.
- **Kinetic game hosts**: Velocity and Paper nodes with Orbis plugins.
- **Development**: owner local machine can run test nodes with separate keys and server names.

---

## 2) Prerequisites
- Java 21 (plugins)
- Python 3.11+ (3.12 recommended)
- Node 20+ and pnpm
- PostgreSQL for `orbis-web`
- SQLite (current default persistence for `orbis-bot`)
- TLS/reverse proxy for public endpoints

---

## 3) Boot order (must follow)
1. `orbis-bot`
2. `orbis-velocity-link`
3. `orbis-paper-agent`
4. `orbis-web`

Reason: cloud control/API must be healthy before edge/game/web consumers start calling it.

---

## 4) Installation quickstart

### 4.1 orbis-bot
```bash
cd orbis-bot
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
python bot.py
```

### 4.2 orbis-velocity-link
```bash
cd orbis-velocity-link
./gradlew clean build
```
Copy built jar into Velocity `plugins/`, configure `config.toml`.

### 4.3 orbis-paper-agent
```bash
cd orbis-paper-agent
./gradlew clean build
```
Copy built jar into Paper/Folia `plugins/`, configure `config.yml`.

### 4.4 orbis-web
```bash
cd orbis-web
pnpm install
pnpm prisma migrate deploy
pnpm build
pnpm start
```

---

## 5) Secrets + `.env` safety (required)
Never store production runtime secrets in repository `.env` files.

Recommended:
- Keep env files under `/etc/orbis/*` (or platform secret manager).
- Inject with service manager (`EnvironmentFile=`) or platform secret injection.
- Keep `.env.example` as schema/template only.

### Safe deploy pattern
- Pull code.
- Do **not** overwrite `/etc/orbis/*`.
- Restart services with existing injected runtime env.

---


## 5.1) Cloudflare + Spaceship + Discord OAuth checklist
Use this flow when your domain is registered at Spaceship and proxied by Cloudflare.

### DNS and edge path
1. In Spaceship, set nameservers to Cloudflare nameservers for the domain.
2. In Cloudflare DNS:
   - `A @ -> <Hetzner_VPS_IP>` (proxied)
   - `A store -> <Hetzner_VPS_IP>` (optional subdomain, proxied)
3. Cloudflare SSL/TLS mode: **Full (strict)**.
4. Reverse proxy/app must preserve host + https headers (`Host`, `X-Forwarded-Proto`).

### NextAuth/Discord OAuth settings
1. Set `NEXTAUTH_URL=https://playorbis.org` in production.
2. Set `DISCORD_CLIENT_ID` and `DISCORD_CLIENT_SECRET`.
3. Discord Developer Portal -> OAuth2 -> Redirects must include:
   - `https://playorbis.org/api/auth/callback/discord`
   - `http://localhost:3000/api/auth/callback/discord` (dev only)
4. In prod, remove/avoid localhost `NEXTAUTH_URL` values from active env injection.

### Symptom mapping
- `Login with Discord` -> `http://localhost:3000/api/auth/error?error=Configuration`:
  - `NEXTAUTH_URL` is wrong for prod and/or Discord OAuth credentials are missing.
- `JWTSessionError` during session callback:
  - custom session logic accessed unavailable DB delegates; fail closed and guard optional stores.

---

## 6) `systemd 203/EXEC` runbook
`status=203/EXEC` means systemd failed to execute the configured binary/script (not usually application logic).

Validate:
```bash
systemctl cat orbis-cloud
which python3
ls -l /root/orbiscloud/orbis-bot/.venv/bin/python
ls -l /root/orbiscloud/orbis-bot/bot.py
```

Fix pattern:
- `ExecStart` uses absolute path to existing interpreter/script.
- `WorkingDirectory` is correct.
- `EnvironmentFile` points to existing readable env file.
- Wrapper scripts have executable bit if used.
- `systemctl daemon-reload && systemctl restart orbis-cloud`.

---

## 7) ORBIS signature key system policy
- Keep `key_id` + `shared_secret` aligned per caller.
- Use scoped keys (proxy, paper, web/storefront, admin-control).
- Rotate by introducing new `key_id`, dual-validating during rollout, then revoking old key.
- Enforce nonce/timestamp windows and replay protection.

---

## 8) Unified owner control panel target (playorbis.org)
Use `orbis-web` as the single OWNER control surface with strict step-up auth.

### Minimum required capabilities
- 2FA-authenticated OWNER session for privileged actions.
- Secret/key management (masked values, rotation workflow, audit-only plaintext exposure rules).
- Cross-node health dashboard (cloud, proxy, paper, web).
- Service lifecycle actions through signed control endpoints (`start/restart/disable`) with allowlisted targets.
- End-to-end traceability (web trigger -> cloud action -> plugin execution ACK).

### Security constraints
- No raw shell command endpoint.
- All control actions signed (ORBIS signature v2) + scoped + audited.
- Destructive actions require step-up re-auth + confirmation.

---

## 9) End-to-end validation flow
1. Confirm `GET /health` on cloud and web health endpoint.
2. Run Discord link flow.
3. Validate proxy access check/gating.
4. Trigger a store/admin action.
5. Confirm action appears in cloud queue.
6. Confirm paper-agent execution + ACK.
7. Validate audit records in web admin.

---

## 10) Common failure themes
- Key/secret/base URL/server-name mismatch.
- Incorrect service manager paths or working directory.
- Over-aggressive polling causing load/latency spikes.
- SQLite contention under burst webhook/action traffic.

---

## 11) Component docs
- `orbis-bot/README.md`
- `orbis-velocity-link/README.md`
- `orbis-paper-agent/README.md`
- `orbis-web/README.md`

Use this guide as canonical and component docs as implementation-specific references.
