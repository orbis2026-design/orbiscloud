# orbis-web

Next.js storefront + admin UI for Orbis network operations.

## Role in the stack

- Player-facing webstore and account features.
- Admin/studio tooling.
- Signed integration calls into Orbis Cloud.

## Cohesion notes

When correctly configured, orbis-web provides commerce/control UX while Cloud + plugins enforce and execute game-side effects.

### Admin Config Control

Use `/admin/control/config` to compare desired bundle versions with node-reported applied versions/hashes.

## Host control API

`/api/admin/control/service/{host}/{name}/{action}` brokers signed calls to host agents for `status|restart|stop|disable`.

Required env for brokering:

- `ORBIS_CONTROL_AGENT_URLS_JSON` (JSON map of host -> agent base URL)
- `ORBIS_CONTROL_KEY_ID`
- `ORBIS_CONTROL_SECRET`
- `ORBIS_CONTROL_STEP_UP_TOKEN`
- `ORBIS_CONTROL_CONFIRM_TOKEN`
- `ORBIS_CONTROL_STEP_UP_MAX_AGE_SECONDS` (optional)

## Edge/DNS expectations

Production web auth assumes:

- DNS is managed at Spaceship (or delegated equivalent) for the public web hostname.
- Cloudflare fronts the hostname with valid TLS and forwards host/proto headers.
- `AUTH_URL` is set to the HTTPS public origin (not localhost).

For full OAuth and DNS steps, see `CONFIG.md` in this package.

## Setup guide (development + production)

### 1) Prerequisites

- Node.js 20+
- pnpm 9+
- PostgreSQL database reachable by `DATABASE_URL`

### 2) Install dependencies (includes AI SDK packages)

Use pnpm so the AI route dependencies are installed from `package.json`:

```bash
cd orbis-web
pnpm install
```

If you need to add them manually in an existing environment, run:

```bash
pnpm add ai @ai-sdk/openai @ai-sdk/anthropic @ai-sdk/google
```

### 3) Environment configuration

Create `.env` from `.env.example` and set at minimum:

- `DATABASE_URL`
- `AUTH_SECRET`
- `AUTH_URL`
- OAuth credentials (Discord, etc.)

For admin AI chat, set provider-specific key settings in the admin config UI.

### 4) Development commands

```bash
# run Next.js dev server
pnpm dev

# in another shell, run schema migrations for local iteration
pnpm prisma:migrate

# regenerate Prisma client after schema changes
pnpm prisma:generate
```

Recommended local verification:

```bash
pnpm lint
pnpm typecheck
```

### 5) Production build/start commands

Migration prerequisite check (required before app startup):

```bash
# verify and apply production migrations before boot
pnpm prisma:deploy

# if database drift is detected (missing tables/columns), run repair
pnpm db:repair
```

Then build/start:

```bash
# install exact locked deps
pnpm install --frozen-lockfile

# build and run
pnpm build
pnpm start
```

If required MFA privilege-session tables/columns are missing, startup logs a structured warning and owner/admin sessions default to `ownerStepUpRequired=true` until migrations are applied.

### 6) Production process example (systemd)

- `ExecStartPre=/usr/bin/pnpm --dir /opt/orbis/orbis-web install --frozen-lockfile`
- `ExecStartPre=/usr/bin/pnpm --dir /opt/orbis/orbis-web prisma:deploy`
- `ExecStart=/usr/bin/pnpm --dir /opt/orbis/orbis-web start`

Make sure `.env` or secret injection contains `DATABASE_URL`; production build and runtime routes require DB connectivity.


## Owner MFA entry point

If `/owner` reports `Owner step-up required`, complete MFA at `/owner/verify` and then continue to the owner panel.

## Cross-service docs
- Root docs index: `docs/DOCUMENTATION_INDEX.md`
- Offline/cracked migration runbook: `docs/OFFLINE_MODE_MIGRATION.md`
