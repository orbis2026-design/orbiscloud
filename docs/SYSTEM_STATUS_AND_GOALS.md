# Orbis System Status + Project Goals

## One sentence
**Orbis is a Discord-governed Minecraft network control plane** where identity, access, purchases, and server actions are coordinated through a signed API, with a premium, minimalist storefront.

---

## Current system status (what is working now)

### Control Plane: Orbis Cloud (Python)
**Tech stack**
- Python 3.10+ (discord.py 2.4.0, FastAPI 0.110, uvicorn 0.27, httpx 0.27, aiosqlite 0.20)
- SQLite database (`orbis.db`) via aiosqlite

**Capabilities**
- Discord bot commands for operations:
  - access policy + maintenance
  - action macros (safe command execution)
  - link flow management
  - ticket + giveaway subsystems (optional)
- Signed API endpoints used by proxy + agents:
  - access checks, maintenance, action queue poll/ack
  - presence updates
  - social: friends + party
- Tebex webhook ingestion:
  - idempotency (event id)
  - store-mapped fulfillment
  - **storefront-only mode** (reject anything without `custom.orbis_uuid`)

**Security state**
- Per-key rate limiting (prevents stampedes/runaway loops)
- Buffered nonce persistence (reduces SQLite write contention)
- Command throttle on agents (caps command execution per tick)

- Per-key secrets and scopes (keyring)
- Anti-replay nonce + timestamp windows
- Tebex signature verification + optional IP allowlist
- Fulfillment prefers strong identity binding (`custom.orbis_uuid`)

---

### Proxy: Velocity Link (Java 17)
**Tech stack**
- Velocity API 3.4.x
- Java toolchain 17
- Optional LuckPerms API (proxy-level grants)

**Capabilities**
- Proxy-level gating at connect time
- In-game `/link` flow bridging to Discord
- Action polling for proxy-level commands (kick/send/broadcast)
- Social commands: friends/party/party chat (Cloud-backed)

**Security**
- Signed requests (KeyId + secret)
- Server-bound enforcement handled in Cloud

---

### Backends: Paper Agent (Java 21)
**Tech stack**
- Paper API 1.21.x
- Java toolchain 21

**Capabilities**
- Polls action queue, executes safe actions
- Macro system for deliverables (LP grants, cosmetics hooks, etc.)
- Heartbeat + status metrics
- Optional joinGate defense-in-depth

**Security**
- Signed requests (KeyId + secret)
- Command allow/deny guards

---

### Storefront: Next.js (Node)
**Tech stack**
- Next.js 15.5.x + React 18
- Tailwind CSS
- NextAuth (Discord OAuth)
- Radix UI accordion, Sonner toasts, zod + react-hook-form
- Tebex Headless API + embedded Tebex.js checkout

**Capabilities**
- Premium minimal rank-centric UI with Orbis branding tokens
- Discord login → fetch linked MC accounts from Cloud
- Basket creation always embeds `custom.orbis_uuid` and discord id
- Checkout embedded in-site

**Security**
- Storefront signs requests to Cloud using a scoped key
- Users cannot spoof UUID/IGN because Cloud verifies linked accounts before basket creation

---

## Are we using “best options” right now?

### Simplicity + cost (strong)
- Python + SQLite for Cloud is very low cost and operationally simple.
- Next.js storefront is a strong default for premium UI with minimal engineering overhead.
- Tebex as MoR handles taxes/chargebacks/checkout complexity.

### Capability (strong, with clear scaling path)
- Action queue model scales well: servers poll, no inbound access required.
- Macro system reduces the need for custom plugins.

Scaling pressure points:
- SQLite may become the bottleneck if you push heavy status telemetry + high concurrency.
  Upgrade path: Postgres + Redis (optional) without changing the architecture.

### Security (improved, still improvable)
Major improvements already present:
- per-key secrets + scopes
- server-bound action polling
- storefront-only fulfillment

Next security improvements worth doing:
- rotate secrets on schedule (weekly/monthly) with dual-key support
- rate limiting per keyId
- structured audit logs for every state change and action exec

### Modernism + UX (strong direction)
- Storefront’s UX is aligned with your “minimal premium” design principle.
- Discord-first identity is consistent across the network and store.

---

## Project goals (concrete)
1) **Identity is the product**: Discord link is the single source of truth for access + purchases.
2) **Zero-friction commerce**: no manual usernames, no spoofing, no “support tickets for delivery”.
3) **No inbound control ports**: all servers poll for work; Cloud pushes via queue.
4) **Tight security boundaries**: per-component keys, scoped permissions, replay protections, auditable actions.
5) **Minimal UI, maximal clarity**: store and Discord outputs share the same visual language.



## Folia readiness
- OrbisPaperAgent uses Paper/Folia schedulers via `net.orbis.OrbisSchedulers` (async + global), so migrating the backend server from Paper to Folia does not require a rewrite of the agent timing model.
- Future gameplay plugins must follow `docs/FOLIA_SUPPORT.md` to remain compatible.
