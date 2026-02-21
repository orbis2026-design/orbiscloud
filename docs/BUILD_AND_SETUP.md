# Orbis: Build + Setup (Patched Bundle)

This bundle contains 4 components:

1) **Orbis Cloud** (Discord bot + FastAPI API)  
2) **Velocity Link** (proxy plugin)  
3) **Paper Agent** (backend executor plugin)  
4) **Storefront** (Next.js Tebex Headless frontend)

If you want the fastest route: run Cloud + Storefront first, then deploy Velocity + Paper Agent.

---

## Prerequisites

### Shared
- DNS + TLS (recommended): `cloud.<domain>` and `store.<domain>`
- Tebex store with Headless enabled
- Discord application for OAuth (Storefront) + Discord bot token (Cloud)

### Orbis Cloud
- Python 3.10+ (3.11 recommended)
- A Linux VM or Windows host (Linux recommended)
- Outbound HTTPS allowed

### Storefront
- Node 20+ (Node 22 recommended)
- Optional: Docker

### Velocity Link
- Java 17+ (Velocity ecosystem baseline)
- Gradle wrapper included

### Paper Agent
- Java 21 (Paper 1.21.x)
- Paper 1.21.x server

---

## Recommended deployment topologies

### A) Single VPS (lowest cost, simplest ops)
Run:
- Orbis Cloud
- Storefront
on one box (Docker or systemd). Proxy and Paper servers can be elsewhere.

Pros: cheapest, easy logs, easy firewall.
Cons: one box failure affects both Cloud + Store.

### B) Split (cleanest trust boundary)
- Cloud on one host
- Storefront on another host (or managed hosting)
Pros: clear separation, easier to scale independently.
Cons: slightly more ops overhead.

---

## Quick start: use the interactive configurator

At bundle root:

```bash
python3 tools/configure_orbis.py
```

It will:
- set recommended security windows for your scale (default 120s skew / 600s nonce TTL)
- enable buffered nonce persistence (NONCE_DB_MODE=buffered)

- generate per-component secrets
- write `.env` files for Cloud and Storefront
- patch example configs for Velocity + Paper Agent
- create backups of old configs (`*.bak`)

---

## Orbis Cloud: build + run

Location: `Orbis_Cloud/orbis-bot/`

### Linux/macOS
```bash
cd Orbis_Cloud/orbis-bot
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python bot.py
```

### Windows (PowerShell)
```powershell
cd Orbis_Cloud\orbis-bot
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
py bot.py
```

### Health check
```bash
curl https://cloud.<domain>/health
```

---

## Storefront: build + run

Location: `orbis-tebex-storefront/`

```bash
cd orbis-tebex-storefront
npm install
npm run dev
```

Production build:
```bash
npm run build
npm run start
```

---

## Reverse proxy (recommended)

You want TLS termination + sane headers for IP forwarding.

### Nginx snippet (conceptual)
- Forward `X-Forwarded-For`
- Forward `X-Forwarded-Proto`
- Set `proxy_read_timeout` >= 30s

(Exact Nginx config varies by host and is intentionally not embedded here.)

---

## Velocity Link: build + deploy

The Velocity project lives under:
`orbis-velocity-link/orbis-velocity-link/`

Build:
```bash
cd orbis-velocity-link/orbis-velocity-link
./gradlew build
```

Deploy:
- Put the shaded jar into `Velocity/plugins/`
- Copy the config template from `src/main/resources/config.toml` into your Velocity plugin config folder
- Edit:
  - `bot_base_url`
  - `key_id`
  - `shared_secret`

Restart Velocity.

---

## Paper Agent: build + deploy

Build:
```bash
cd orbis-paper-agent
./gradlew build
```

Deploy:
- Put jar into `Paper/plugins/`
- Copy `src/main/resources/config.yml` into plugin config folder
- Edit:
  - `apiBaseUrl`
  - `serverName`
  - `keyId`
  - `sharedSecret`

Restart Paper.

---

## Tebex webhook wiring

In Tebex Control Panel:
- Webhook URL: `https://cloud.<domain>/tebex/webhook`
- Webhook secret: matches `TEBEX_WEBHOOK_SECRET` in Orbis Cloud `.env`

Important: this bundle runs **storefront-only fulfillment**.
If a payment does not include `custom.orbis_uuid`, Cloud will reject it.

---

## First end-to-end validation

1) Cloud online: `/health` ok  
2) Storefront online: open `/link` and Discord sign-in works  
3) Storefront can fetch linked accounts from Cloud  
4) Create a basket, proceed to checkout  
5) Complete purchase
6) Verify Cloud logs show:
   - Tebex event accepted (not rejected)
   - Discord role sync applied (if mapped)
   - Server action queued + executed (if a Paper Agent is connected)



## Paper → Folia readiness
This bundle is Folia-ready at the code level. Read `docs/FOLIA_SUPPORT.md` for the required development rules and scheduler usage.
