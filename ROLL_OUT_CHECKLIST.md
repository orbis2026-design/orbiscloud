# Orbis Patches Rollout Checklist (Keyring + Storefront-only Tebex)

This checklist applies the patched bundle contained in this zip:
- Orbis Cloud (Discord bot + API)
- Velocity Link (proxy plugin)
- Paper Agent (backend plugin)
- Storefront (Next.js Tebex Headless)

## 0) Naming + topology assumptions
- Proxy keyId: `proxy`
- Survival agent keyId: `agent-survival`
- Storefront keyId: `storefront`
- Cloud base URL: `https://<CLOUD_DOMAIN>`
- Storefront URL: `https://<STORE_DOMAIN>`
- Server name used by Paper Agent: `survival`
- Action poll targets: `proxy` and `survival`

If your server names differ, update:
- Paper Agent `serverName`
- Cloud keyring `servers` bindings
- Velocity/Paper poll paths/templates if customized

---

## 1) Generate secrets (do this once)
Create 3 long random secrets (32+ chars) **unique per key**:
- `SECRET_PROXY`
- `SECRET_AGENT_SURVIVAL`
- `SECRET_STOREFRONT`

Also generate:
- `NEXTAUTH_SECRET` (storefront)
- `TEBEX_WEBHOOK_SECRET` (cloud)

---

## 2) Orbis Cloud deployment
### 2.1 Configure environment
In `Orbis_Cloud/orbis-bot/.env` (start from `.env.example`):

**Hard requirements**
- Discord bot token: `DISCORD_TOKEN=...`
- Public base URL(s) you already use (if applicable)
- `TEBEX_WEBHOOK_SECRET=...`
- `TEBEX_REQUIRE_CUSTOM_UUID=true`  ✅ storefront-only fulfillment (reject everything else)

**Latency-friendly replay windows**
- `SIG_MAX_SKEW_SECONDS=180`
- `NONCE_TTL_SECONDS=900`

**Keyring enforcement**
- `REQUIRE_KEY_ID=true`
- `ALLOW_LEGACY_SIG=false`

**Keyring JSON**
Example:
```json
{
  "proxy": {
    "secret": "SECRET_PROXY",
    "scopes": ["access:*","linkcode:*","social:*","player:*","maintenance:*","actions:*"],
    "servers": ["proxy"]
  },
  "agent-survival": {
    "secret": "SECRET_AGENT_SURVIVAL",
    "scopes": ["access:*","maintenance:*","actions:*","agent:*"],
    "servers": ["survival"]
  },
  "storefront": {
    "secret": "SECRET_STOREFRONT",
    "scopes": ["storefront:*","status:*","mc:*"],
    "servers": []
  }
}
```

### 2.2 Start Cloud
From `Orbis_Cloud/orbis-bot/`:
- Create venv, install requirements, run `python bot.py`
- Verify:
  - `GET /health` -> ok
  - Discord bot comes online

### 2.3 Verify Tebex webhook
In Tebex panel:
- Webhook URL: `https://<CLOUD_DOMAIN>/tebex/webhook`
- Webhook secret: matches `TEBEX_WEBHOOK_SECRET`

**Expected behavior (by design):**
- Purchases not created by our storefront will be **rejected** (missing `custom.orbis_uuid`).
- Storefront-created purchases will include `custom` and will fulfill.

---

## 3) Velocity Link rollout
### 3.1 Configure Velocity plugin
In `orbis-velocity-link/src/main/resources/config.toml` (or your deployed config):
- `bot_base_url = "https://<CLOUD_DOMAIN>"`
- `key_id = "proxy"`
- `shared_secret = "SECRET_PROXY"`

### 3.2 Deploy
- Build jar via gradle (or use your build pipeline)
- Drop jar into Velocity plugins
- Restart proxy

### 3.3 Validate
- Joining gated server triggers access checks successfully
- `/link` in-game generates link code
- No 401s in Cloud logs

---

## 4) Paper Agent rollout
### 4.1 Configure Paper Agent
In `orbis-paper-agent/src/main/resources/config.yml` (or your deployed config):
- `apiBaseUrl: "https://<CLOUD_DOMAIN>"`
- `keyId: "agent-survival"`
- `sharedSecret: "SECRET_AGENT_SURVIVAL"`
- `serverName: "survival"`

### 4.2 Deploy
- Build jar via gradle
- Drop into Paper `plugins/`
- Restart server

### 4.3 Validate
- Agent polls actions without 401
- Cloud shows heartbeats / status improvements (if enabled)
- Try a safe macro/action from Discord to confirm execution

---

## 5) Storefront rollout (v0.3)
### 5.1 Discord OAuth app
In Discord Developer Portal:
- Add redirect URL:
  - `https://<STORE_DOMAIN>/api/auth/callback/discord`

### 5.2 Configure env
In `orbis-tebex-storefront/.env`:
- `TEBEX_WEBSTORE_TOKEN=...`
- `PUBLIC_BASE_URL=https://<STORE_DOMAIN>`
- `NEXTAUTH_URL=https://<STORE_DOMAIN>`
- `NEXTAUTH_SECRET=...`
- `DISCORD_CLIENT_ID=...`
- `DISCORD_CLIENT_SECRET=...`
- `ORBIS_CLOUD_BASE_URL=https://<CLOUD_DOMAIN>`
- `ORBIS_STOREFRONT_KEY_ID=storefront`
- `ORBIS_STOREFRONT_SECRET=SECRET_STOREFRONT`

### 5.3 Deploy
- Run `npm i && npm run build && npm run start` (or host on your preferred platform)

### 5.4 Validate end-to-end
1) Visit `/link` and sign in with Discord
2) Select linked Minecraft account
3) Choose a rank
4) Go to checkout, complete purchase
5) Confirm:
   - Cloud logs show webhook accepted (not rejected)
   - Discord roles applied (if mapped)
   - Server action queued + executed (LuckPerms grant etc.)

---

## 6) Cutover safety checks
- Cloud: `ALLOW_LEGACY_SIG=false` (already default) so only KeyId clients can operate.
- Ensure Velocity and Paper configs are updated before toggling in production.
- Keep a temporary “break glass” maintenance bypass permission for staff.

---

## 7) Troubleshooting quick map
### 401 Unauthorized
- Wrong `shared_secret` for that `X-Orbis-KeyId`
- Missing `X-Orbis-KeyId`
- Clock drift exceeds `SIG_MAX_SKEW_SECONDS`

### Webhook rejected
- Missing `custom.orbis_uuid` (expected for non-storefront checkouts)
- Storefront not setting custom fields (verify `.env` and route is used)

### Actions not executing
- Wrong server binding (agent key only allowed for `survival`)
- Action created for different server than agent polls



## Folia readiness check
- [ ] No new BukkitScheduler usage; use `net.orbis.OrbisSchedulers`.
- [ ] Any entity/world changes scheduled correctly (entity/region).
- [ ] Any I/O is async (AsyncScheduler).
